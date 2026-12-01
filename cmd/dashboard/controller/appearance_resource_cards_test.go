package controller

import (
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestResourceCardAppearanceOrder(t *testing.T) {
	for _, theme := range []string{"user-dist", "paper-dist", "doraemon-dist"} {
		for _, test := range []struct {
			order []string
			valid bool
		}{
			{[]string{"diskUsage", "memoryUsage", "connections", "averageCpu"}, true},
			{[]string{"diskUsage", "memoryUsage", "connections", "connections"}, false},
			{[]string{"diskUsage"}, false},
			{[]string{"diskUsage", "memoryUsage", "connections", "unexpected"}, false},
		} {
			features := map[string]any{
				"resourceCards": map[string]any{"enabled": true, "memoryUsage": false, "order": test.order},
				"traffic":       map[string]any{"enabled": true, "toggleInterval": 5000},
			}
			raw, err := json.Marshal(map[string]any{"version": 1, "enabled": true, "features": features})
			require.NoError(t, err)
			result, err := validateThemeAppearance(theme, raw)
			if test.valid {
				require.NoError(t, err, theme)
				require.JSONEq(t, string(raw), result)
			} else {
				require.Error(t, err, theme)
			}
		}
	}
}
