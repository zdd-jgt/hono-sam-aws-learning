package profile

import "testing"

func TestBuildIntroduction(t *testing.T) {
	introduction := BuildIntroduction("  octocat  ")
	want := "大家好，我是 @octocat。我喜欢用代码记录想法、解决问题，也在持续探索新的技术与项目。欢迎通过我的 GitHub 主页了解我的作品和最新进展。"

	if introduction != want {
		t.Fatalf("BuildIntroduction() = %q, want %q", introduction, want)
	}
}
