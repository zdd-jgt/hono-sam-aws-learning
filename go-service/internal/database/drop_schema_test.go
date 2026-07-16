package database

import "testing"

func TestIsPreviewSchema(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name   string
		schema string
		want   bool
	}{
		{name: "feature", schema: "feature_20260711_pr_101", want: true},
		{name: "fix", schema: "fix_profile_api_pr_9", want: true},
		{name: "missing PR number", schema: "feature_20260711", want: false},
		{name: "zero PR number", schema: "feature_20260711_pr_0", want: false},
		{name: "public", schema: "public", want: false},
		{name: "similar prefix", schema: "feature", want: false},
		{name: "unmanaged schema", schema: "customer_data", want: false},
	}

	for _, test := range tests {
		test := test
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()
			if got := isPreviewSchema(test.schema); got != test.want {
				t.Fatalf("isPreviewSchema(%q) = %v, want %v", test.schema, got, test.want)
			}
		})
	}
}
