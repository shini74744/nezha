package controller

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/nezhahq/nezha/model"
	"github.com/nezhahq/nezha/service/singleton"
	"github.com/stretchr/testify/require"
)

func TestAtlasFirstPaintPublicDataAndGate(t *testing.T) {
	setupServerGroupVisibilityFixture(t)
	old := singleton.Conf
	singleton.Conf = &singleton.ConfigClass{Config: &model.Config{}}
	t.Cleanup(func() { singleton.Conf = old })
	require.NoError(t, singleton.DB.AutoMigrate(&model.LinkAtlasSetting{}))
	graph := model.AtlasGraph{Nodes: []model.AtlasNode{{Level: 0, Machine: "public"}, {Level: 1, Machine: "hidden"}}, Links: []model.AtlasLink{}}
	require.NoError(t, singleton.DB.Create(&model.LinkAtlasSetting{ID: 1, Enabled: true, Graph: graph}).Error)
	server, _ := singleton.ServerShared.Get(1)
	server.Name = "public</script>"
	check := func(url, cookie, token string) (bool, string) {
		rec := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(rec)
		c.Request = httptest.NewRequest("GET", url, nil)
		if cookie != "" {
			c.Request.AddCookie(&http.Cookie{Name: "nz-jwt", Value: cookie})
		}
		if token != "" {
			c.Request.Header.Set("Authorization", token)
		}
		done := serveAtlasFirstPaint(c, "link-atlas.html", strings.NewReader("<script>const x=/*__ATLAS_PUBLIC_SNAPSHOT__*/null;</script>"), 200)
		if done {
			require.Contains(t, rec.Header().Get("Cache-Control"), "no-store")
		}
		return done, rec.Body.String()
	}
	done, body := check("/link-atlas", "", "")
	require.True(t, done)
	require.Contains(t, body, `public\u003c/script\u003e`)
	require.NotContains(t, body, "hidden")
	done, _ = check("/link-atlas/", "", "")
	require.True(t, done)
	done, _ = check("/link-atlas.html", "", "")
	require.False(t, done)
	done, _ = check("/link-atlas", "session", "")
	require.False(t, done)
	done, _ = check("/link-atlas", "", "Bearer test")
	require.False(t, done)
	singleton.Conf.ForceAuth = true
	done, _ = check("/link-atlas", "", "")
	require.False(t, done)
	singleton.Conf.ForceAuth = false
	singleton.Conf.FrontendPasswordHash = "test"
	done, _ = check("/link-atlas", "", "")
	require.False(t, done)
}
