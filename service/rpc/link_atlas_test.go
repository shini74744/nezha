package rpc

import (
	"context"
	"github.com/nezhahq/nezha/model"
	pb "github.com/nezhahq/nezha/proto"
	"github.com/nezhahq/nezha/service/singleton"
	"github.com/stretchr/testify/require"
	"net"
	"testing"
	"time"
)

func TestAtlasICMPDirectionsAreIndependentAndBoundToStream(t *testing.T) {
	servers := []*model.Server{requestTaskSecurityServer(7, 200, "atlas-a"), requestTaskSecurityServer(8, 200, "atlas-b")}
	setupRequestTaskSecurityFixture(t, servers, nil, map[uint64]model.UserInfo{200: {Role: model.RoleMember}}, nil)
	for i := range servers {
		s, _ := singleton.ServerShared.Get(uint64(7 + i))
		s.AttachStateStream(stateGenerationStream{}).UpdateState(&model.HostState{}, time.Now())
		stream := &requestTaskSecurityStream{ctx: context.Background()}
		s.SetTaskStream(stream)
		ip := []string{"203.0.113.12", "203.0.113.11"}[i]
		delay := float32(11 + 7*i)
		sent := 0
		stream.onSend = func(task *pb.Task) {
			sent++
			require.EqualValues(t, model.TaskTypeICMPPing, task.Type)
			require.Equal(t, ip, task.Data)
			for _, wrong := range []struct{ reporter, kind uint64 }{{99, task.Type}, {s.ID, model.TaskTypeTCPPing}} {
				require.True(t, deliverLatencyResult(&pb.TaskResult{Id: task.Id, Type: wrong.kind, Successful: true, Delay: 999}, wrong.reporter, stream))
			}
			require.True(t, deliverLatencyResult(&pb.TaskResult{Id: task.Id, Type: task.Type, Successful: true, Delay: delay}, s.ID, stream))
		}
		r := PeerICMP(context.Background(), s, net.ParseIP(ip))
		require.Equal(t, "ok", r.Status)
		require.Equal(t, float64(delay), *r.DelayMS)
		require.Equal(t, "no_address", PeerICMP(context.Background(), s, net.ParseIP("127.0.0.1")).Status)
		require.Equal(t, 1, sent)
	}
	require.True(t, deliverLatencyResult(&pb.TaskResult{Id: latencyTaskMask | 99991, Type: model.TaskTypeICMPPing}, 7, nil))
	require.False(t, deliverLatencyResult(&pb.TaskResult{Id: 123, Type: model.TaskTypeICMPPing}, 7, nil))
}
