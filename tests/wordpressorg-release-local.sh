#!/usr/bin/env bash
# Integration test only: no public SVN writes and no real credentials.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
unset SVN_PASSWORD
svnadmin create "$tmp/repository"
url="file://$tmp/repository"
svn mkdir --quiet "$url/trunk" "$url/tags" "$url/assets" -m 'Create local fixture'
mkdir -p "$tmp/old/includes/retired"
printf 'Stable tag: 0.0.1\n' > "$tmp/old/readme.txt"
printf 'obsolete\n' > "$tmp/old/includes/retired/old.php"
printf 'obsolete\n' > "$tmp/old/remove.txt"
svn import --quiet "$tmp/old" "$url/trunk" -m 'Old fixture'
svn copy --quiet "$url/trunk" "$url/tags/0.0.1" -m 'Immutable old version'
svn export --quiet "$url/tags/0.0.1" "$tmp/old-tag"
fixture="$tmp/project"
mkdir -p "$fixture/tools" "$fixture/includes" "$fixture/assets"
sed "s|^url=https://plugins.svn.wordpress.org/dendrila-privacy$|url=$url|" "$root/tools/wordpressorg-release.sh" > "$fixture/tools/wordpressorg-release.sh"
grep -Fx "url=$url" "$fixture/tools/wordpressorg-release.sh"
printf '%s\n' '<?php' ' * Version: 0.0.2' "    const VERSION = '0.0.2';" > "$fixture/dendrila-privacy.php"
printf 'Stable tag: 0.0.2\n' > "$fixture/readme.txt"
printf 'fixture license\n' > "$fixture/LICENSE"
printf 'runtime file\n' > "$fixture/includes/new.php"
printf 'runtime style\n' > "$fixture/assets/new.css"
cp "$root/.distignore" "$fixture/.distignore"
printf 'fixture changelog\n' > "$fixture/changelog.txt"
bash "$fixture/tools/wordpressorg-release.sh" verify 0.0.2
test "$(svn cat "$url/trunk/readme.txt")" = 'Stable tag: 0.0.1'
tags=$(svn ls "$url/tags/")
if grep -Fxq '0.0.2/' <<< "$tags"; then echo 'Dry run created a remote tag' >&2; exit 1; fi
SVN_PASSWORD=local-fixture-not-a-real-credential bash "$fixture/tools/wordpressorg-release.sh" publish 0.0.2
test "$(svn cat "$url/trunk/readme.txt")" = 'Stable tag: 0.0.2'
svn export --quiet "$url/tags/0.0.1" "$tmp/old-tag-after"
diff -qr "$tmp/old-tag" "$tmp/old-tag-after"
svn export --quiet "$url/trunk" "$tmp/trunk-after"
test ! -e "$tmp/trunk-after/remove.txt"
test ! -e "$tmp/trunk-after/includes/retired"
test -f "$tmp/trunk-after/includes/new.php"
bash "$fixture/tools/wordpressorg-release.sh" verify 0.0.2
revision_before=$(svnlook youngest "$tmp/repository")
if SVN_PASSWORD=local-fixture-not-a-real-credential bash "$fixture/tools/wordpressorg-release.sh" publish 0.0.2; then
  echo 'Duplicate release unexpectedly succeeded' >&2; exit 1
fi
test "$(svnlook youngest "$tmp/repository")" = "$revision_before"
echo 'Local SVN release, deletion, verification and duplicate protection passed.'
