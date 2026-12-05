package controller

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"reflect"

	"github.com/gin-gonic/gin"
	appearance "github.com/nezhahq/nezha/appearance/defaults"
	"github.com/nezhahq/nezha/service/singleton"
)

var networkStages = [...]string{"idle", "low", "medium", "mediumHigh", "high", "peak"}
var layoutLimits = map[string][2]int{
	"totalFont": {8, 26}, "totalX": {-40, 40}, "totalY": {-24, 24},
	"rateFont": {8, 26}, "rateScale": {60, 150}, "rateX": {-40, 40}, "rateY": {-24, 24},
}

func validateLayoutStage(value any) error {
	row, ok := value.(map[string]any)
	if !ok || len(row) != len(layoutLimits) {
		return errors.New("布局字段不完整")
	}
	for key, limits := range layoutLimits {
		n, ok := row[key].(float64)
		if !ok || n < float64(limits[0]) || n > float64(limits[1]) || n != float64(int(n)) {
			return fmt.Errorf("布局参数超出范围: %s", key)
		}
	}
	return nil
}
func validateNetworkProfiles(value any) error {
	profiles, ok := value.(map[string]any)
	if !ok || len(profiles) != 2 {
		return errors.New("布局需要电脑和手机两套参数")
	}
	for _, device := range []string{"desktop", "mobile"} {
		stages, ok := profiles[device].(map[string]any)
		if !ok || len(stages) != len(networkStages) {
			return errors.New("布局档位不完整")
		}
		for _, key := range networkStages {
			if err := validateLayoutStage(stages[key]); err != nil {
				return err
			}
		}
	}
	return nil
}

type layoutChange struct {
	Device string         `json:"device"`
	Stage  string         `json:"stage"`
	Before map[string]any `json:"before"`
	After  map[string]any `json:"after"`
}

// Apply edits to their original stages only. Parallel edits to other devices,
// stages and appearance settings survive, while conflicting edits are reported.
func applyNetworkLayout(raw string, changes []layoutChange) (string, error) {
	var doc appearanceDocument
	if raw != "" {
		if err := json.Unmarshal([]byte(raw), &doc); err != nil {
			return "", err
		}
	}
	speed := doc.Features["speed"]
	if !doc.Enabled || speed["enabled"] != true || speed["overviewEnabled"] == false || speed["overviewEditor"] != true {
		return "", errors.New("前台布局调节已关闭")
	}
	if len(changes) == 0 || len(changes) > 12 {
		return "", errors.New("无效的布局变更数")
	}
	if speed["overviewLayout"] == nil {
		var defs []appearanceDefinition
		if err := json.Unmarshal(appearance.Manifest, &defs); err != nil {
			return "", err
		}
		for _, d := range defs {
			if d.Key == "speed" {
				speed["overviewLayout"] = d.Defaults["overviewLayout"]
				break
			}
		}
	}
	if err := validateNetworkProfiles(speed["overviewLayout"]); err != nil {
		return "", err
	}
	profiles := speed["overviewLayout"].(map[string]any)
	seen := map[[2]string]bool{}
	for _, change := range changes {
		stages, ok := profiles[change.Device].(map[string]any)
		target := [2]string{change.Device, change.Stage}
		if !ok || stages[change.Stage] == nil || seen[target] {
			return "", errors.New("无效或重复的设备和档位")
		}
		if err := validateLayoutStage(change.After); err != nil {
			return "", err
		}
		if !reflect.DeepEqual(stages[change.Stage], change.Before) {
			return "", errors.New("该档位已被其他管理员修改，请重新打开调节窗口")
		}
		seen[target] = true
		stages[change.Stage] = change.After
	}
	next, err := json.Marshal(doc)
	return string(next), err
}
func updateNetworkLayout(c *gin.Context) (any, error) {
	theme, err := appearanceTheme(c.Query("theme"))
	if err != nil || theme == "doraemon-dist" {
		return nil, errors.New("该主题未启用网络卡片调节")
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 24<<10)
	var input struct {
		Changes []layoutChange `json:"changes"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		return nil, err
	}
	settingsMutationMu.Lock()
	defer settingsMutationMu.Unlock()
	conf := singleton.Conf
	stored, code := conf.AppearanceConfig, conf.CustomCode
	if theme == "paper-dist" {
		stored, code = conf.PaperAppearanceConfig, ""
	}
	next, err := applyNetworkLayout(stored, input.Changes)
	if err != nil {
		return nil, err
	}
	form := appearanceForm{Revision: appearanceRevision(stored, code)}
	if err := saveThemeAppearance(conf.Config, theme, form, next, conf.Save); err != nil {
		return nil, err
	}
	return true, nil
}
