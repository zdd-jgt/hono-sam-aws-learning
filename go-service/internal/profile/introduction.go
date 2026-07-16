package profile

import (
	"fmt"
	"strings"
)

func BuildIntroduction(username string) string {
	username = strings.TrimSpace(username)
	return fmt.Sprintf(
		"大家好，我是 @%s。我喜欢用代码记录想法、解决问题，也在持续探索新的技术与项目。欢迎通过我的 GitHub 主页了解我的作品和最新进展。",
		username,
	)
}
