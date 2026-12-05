package controller

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/nezhahq/nezha/model"
	"github.com/nezhahq/nezha/pkg/i18n"
	"github.com/nezhahq/nezha/service/singleton"
	"github.com/stretchr/testify/require"
)

func TestNetworkLayoutPermissionsAndDurability(t *testing.T) {
	previous, loc := singleton.Conf, singleton.Localizer
	t.Cleanup(func() { singleton.Conf = previous; singleton.Localizer = loc })
	singleton.Localizer = i18n.NewLocalizer("en_US", "nezha", "translations", i18n.Translations)
	file := filepath.Join(t.TempDir(), "config.yaml")
	require.NoError(t, os.WriteFile(file, []byte("jwt_secret_key: test-secret\nagent_secret_key: test-agent\nuser_template: user-dist\n"), 0600))
	templates := []model.FrontendTemplate{{Path: "user-dist"}}
	conf := &model.Config{}
	require.NoError(t, conf.Read(file, templates))
	singleton.Conf = &singleton.ConfigClass{Config: conf}
	before := map[string]any{"totalFont": 13, "totalX": 0, "totalY": 0, "rateFont": 13, "rateScale": 100, "rateX": 0, "rateY": 0}
	after := map[string]any{}
	for k, v := range before {
		after[k] = v
	}
	after["rateFont"] = 16
	change := layoutChange{"desktop", "idle", before, after}
	call := func(user *model.User, changes []layoutChange, csrf bool) bool {
		router := gin.New()
		router.Use(func(c *gin.Context) {
			if user != nil {
				c.Set(model.CtxKeyAuthorizedUser, user)
			}
			c.Next()
		}, csrfMiddleware())
		router.PATCH("/layout", restScopeMiddleware(model.ScopeAdminAll), adminHandler(updateNetworkLayout))
		b, err := json.Marshal(map[string]any{"changes": changes})
		require.NoError(t, err)
		req := httptest.NewRequest("PATCH", "/layout", bytes.NewReader(b))
		req.Header.Set("Content-Type", "application/json")
		if csrf {
			token := issueCSRFToken()
			req.AddCookie(&http.Cookie{Name: csrfCookieName, Value: token})
			req.Header.Set(csrfHeaderName, token)
		}
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		var result model.CommonResponse[any]
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &result))
		return result.Success
	}
	raw := `{"version":1,"enabled":true,"features":{"speed":{"enabled":true,"overviewEditor":true,"overviewBits":false}}}`
	conf.AppearanceConfig = raw
	conf.CustomCode = "keep-existing"
	conf.PaperAppearanceConfig = "other-theme"
	admin := &model.User{Role: model.RoleAdmin}
	for _, user := range []*model.User{nil, {Role: model.RoleMember}} {
		require.False(t, call(user, []layoutChange{change}, true))
		require.Equal(t, raw, conf.AppearanceConfig)
	}
	require.False(t, call(admin, []layoutChange{change}, false))
	require.Equal(t, raw, conf.AppearanceConfig)
	for _, disabled := range []string{`{"version":1,"enabled":true,"features":{"speed":{"enabled":true}}}`,
		`{"version":1,"enabled":true,"features":{"speed":{"enabled":false,"overviewEditor":true}}}`,
		`{"version":1,"enabled":true,"features":{"speed":{"enabled":true,"overviewEnabled":false,"overviewEditor":true}}}`,
		`{"version":1,"enabled":false,"features":{"speed":{"enabled":true,"overviewEditor":true}}}`} {
		conf.AppearanceConfig = disabled
		require.False(t, call(admin, []layoutChange{change}, true))
		require.Equal(t, disabled, conf.AppearanceConfig)
	}
	conf.AppearanceConfig = raw
	after["rateFont"] = 80
	require.False(t, call(admin, []layoutChange{change}, true))
	after["rateFont"] = 16
	require.False(t, call(admin, []layoutChange{change, change}, true))
	require.Equal(t, raw, conf.AppearanceConfig)
	require.True(t, call(admin, []layoutChange{change}, true))
	saved := conf.AppearanceConfig
	require.False(t, call(admin, []layoutChange{change}, true), "stale stage")
	require.Equal(t, saved, conf.AppearanceConfig)
	reload := &model.Config{}
	require.NoError(t, reload.Read(file, templates))
	require.Equal(t, saved, reload.AppearanceConfig)
	require.Equal(t, "keep-existing", reload.CustomCode)
	require.Equal(t, "other-theme", reload.PaperAppearanceConfig)
	var doc appearanceDocument
	require.NoError(t, json.Unmarshal([]byte(saved), &doc))
	speed := doc.Features["speed"]
	require.Equal(t, false, speed["overviewBits"])
	profiles := speed["overviewLayout"].(map[string]any)
	require.NoError(t, validateNetworkProfiles(profiles))
	require.Equal(t, float64(16), profiles["desktop"].(map[string]any)["idle"].(map[string]any)["rateFont"])
	require.Equal(t, float64(12), profiles["mobile"].(map[string]any)["idle"].(map[string]any)["rateFont"])
}
