package controller

import (
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/nezhahq/nezha/model"
	"github.com/nezhahq/nezha/service/singleton"
)

type atlasBucketKey struct {
	pair atlasPair
	slot int64
}
type atlasCounts struct {
	Total int `json:"total"`
	OK    int `json:"ok"`
}

var atlasPending = struct {
	sync.Mutex
	counts map[atlasBucketKey]atlasCounts
}{counts: map[atlasBucketKey]atlasCounts{}}

func recordAtlasSample(src, dst string, status string, now time.Time) {
	switch status {
	case "ok", "offline", "timeout", "agent_timeout", "unreachable", "error":
	default:
		return
	}
	key := atlasBucketKey{atlasPair{src, dst}, now.Unix() / 300 * 300}
	atlasPending.Lock()
	c := atlasPending.counts[key]
	c.Total++
	if status == "ok" {
		c.OK++
	}
	atlasPending.counts[key] = c
	atlasPending.Unlock()
}

func flushAtlasHistory(db *gorm.DB, now time.Time) error {
	atlasPending.Lock()
	batch := atlasPending.counts
	atlasPending.counts = map[atlasBucketKey]atlasCounts{}
	atlasPending.Unlock()
	cutoff := now.Add(-24*time.Hour).Unix() / 300 * 300
	rows := make([]model.AtlasSampleBucket, 0, len(batch))
	for k, v := range batch {
		if k.slot >= cutoff {
			rows = append(rows, model.AtlasSampleBucket{Slot: k.slot, Source: k.pair.from, Target: k.pair.to, Total: v.Total, OK: v.OK})
		}
	}
	err := db.Transaction(func(tx *gorm.DB) error {
		if len(rows) > 0 {
			upsert := clause.OnConflict{Columns: []clause.Column{{Name: "slot"}, {Name: "source"}, {Name: "target"}}, DoUpdates: clause.Assignments(map[string]interface{}{"total": gorm.Expr("total + excluded.total"), "ok": gorm.Expr("ok + excluded.ok")})}
			if err := tx.Clauses(upsert).CreateInBatches(&rows, 100).Error; err != nil {
				return err
			}
		}
		return tx.Where("slot < ?", cutoff).Delete(&model.AtlasSampleBucket{}).Error
	})
	if err != nil {
		atlasPending.Lock()
		for k, v := range batch {
			if k.slot >= cutoff {
				c := atlasPending.counts[k]
				c.OK += v.OK
				c.Total += v.Total
				atlasPending.counts[k] = c
			}
		}
		atlasPending.Unlock()
	}
	return err
}

type atlasHour struct {
	Source, Target string
	Hour           int64
	Total, OK      int
}
type atlasHistoryLine struct {
	From  string        `json:"from"`
	To    string        `json:"to"`
	Hours []atlasCounts `json:"hours"`
}
type atlasHistoryResult struct {
	Start int64              `json:"start"`
	Lines []atlasHistoryLine `json:"lines"`
}

var atlasHistoryCache struct {
	sync.Mutex
	db      *gorm.DB
	updated time.Time
	start   int64
	byPair  map[atlasPair][]atlasCounts
}

func getAtlasHistory(c *gin.Context) (*atlasHistoryResult, error) {
	graph, err := getLinkAtlas(c)
	if err != nil {
		return nil, err
	}
	now := time.Now()
	start := now.Unix()/3600*3600 - 23*3600
	result := &atlasHistoryResult{Start: start, Lines: []atlasHistoryLine{}}
	if len(graph.Links) == 0 {
		return result, nil
	}
	ids := map[string]string{}
	for _, n := range graph.Nodes {
		if s, ok := singleton.ServerShared.Get(n.ID); ok {
			ids[n.Key] = s.UUID
		}
	}
	atlasHistoryCache.Lock()
	if atlasHistoryCache.db != singleton.DB || atlasHistoryCache.start != start || now.Sub(atlasHistoryCache.updated) >= time.Minute {
		var rows []atlasHour
		err = singleton.DB.WithContext(c.Request.Context()).Model(&model.AtlasSampleBucket{}).Select("source,target,(slot / 3600) * 3600 AS hour,SUM(total) AS total,SUM(ok) AS ok").Where("slot >= ?", start).Group("source,target,(slot / 3600)").Scan(&rows).Error
		if err != nil {
			atlasHistoryCache.Unlock()
			return nil, err
		}
		buckets := map[atlasPair][]atlasCounts{}
		for _, r := range rows {
			p := atlasPair{r.Source, r.Target}
			i := (r.Hour - start) / 3600
			if i < 0 || i >= 24 {
				continue
			}
			if buckets[p] == nil {
				buckets[p] = make([]atlasCounts, 24)
			}
			buckets[p][i] = atlasCounts{Total: r.Total, OK: r.OK}
		}
		atlasHistoryCache.byPair = buckets
		atlasHistoryCache.db = singleton.DB
		atlasHistoryCache.updated = now
		atlasHistoryCache.start = start
	}
	byPair := atlasHistoryCache.byPair
	atlasHistoryCache.Unlock()
	for _, l := range graph.Links {
		a, b := ids[l.From], ids[l.To]
		if a == "" || b == "" {
			continue
		}
		for _, dir := range [][4]string{{a, b, l.From, l.To}, {b, a, l.To, l.From}} {
			cells := byPair[atlasPair{dir[0], dir[1]}]
			if cells == nil {
				cells = make([]atlasCounts, 24)
			}
			result.Lines = append(result.Lines, atlasHistoryLine{dir[2], dir[3], cells})
		}
	}
	return result, nil
}
