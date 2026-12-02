#!/usr/bin/env bash
set -euo pipefail

repo=ELRAPOZITO/NIX-Android-Releases
export GH_REPO="$repo"
tag=$GITHUB_REF_NAME
marker="<!-- nix-android:$GITHUB_SHA -->"
device_note='Validação em aparelho físico pendente nesta pré-alpha. A compilação, a assinatura e a integridade do APK foram verificadas.'
read -r version build < <(jq -er '[.version,.build] | @tsv' "${NIX_RELEASE_INFO:?metadados da revisão validada}")
cd "$RUNNER_TEMP/nix-apks"

assets=("NIX-Teste-$version-arm64.apk")
prerelease=(--prerelease)
if [[ $NIX_VARIANT == both ]]; then
  assets+=("NIX-$version-arm64.apk")
  prerelease=()
fi
test -s nix-source.tar.gz
sha256sum "${assets[@]}" nix-source.tar.gz > SHA256SUMS.txt

verify_assets() {
  local file sha
  for file in "${assets[@]}" nix-source.tar.gz SHA256SUMS.txt; do
    read -r sha _ < <(sha256sum "$file")
    jq -e --arg name "$file" --arg sha "sha256:$sha" \
      'any(.assets[]; .name == $name and .digest == $sha)' public-assets.json >/dev/null
  done
}

if ! gh release view "$tag" --json body,isDraft > public-release.json 2>/dev/null; then
  {
    printf 'NIX Android %s · build %s\n\n' "$version" "$build"
    cat "${NIX_RELEASE_NOTES_FILE:?novidades da revisão validada}"
    if [[ ${NIX_RELEASE_DEVICE_TEST_PENDING:-false} == true ]]; then
      printf '\n%s\n' "$device_note"
    fi
    printf '\nCódigo-fonte correspondente (GPL-3.0) · %s\n\n%s\n' "$NIX_SOURCE_URL" "$marker"
  } > public-release-notes.md
  gh release create "$tag" --target main --draft --title "NIX Android $version" --notes-file public-release-notes.md "${prerelease[@]}"
  gh release view "$tag" --json body,isDraft > public-release.json
fi
jq -e --arg marker "$marker" '.body | contains($marker)' public-release.json >/dev/null
if [[ ${NIX_RELEASE_DEVICE_TEST_PENDING:-false} == true ]] &&
  ! jq -e --arg note "$device_note" '.body | contains($note)' public-release.json >/dev/null; then
  jq -er --arg note "$device_note" '.body + "\n\n" + $note' public-release.json > public-release-notes.md
  gh release edit "$tag" --notes-file public-release-notes.md
fi
if jq -e '.isDraft' public-release.json >/dev/null; then
  gh release upload "$tag" "${assets[@]}" nix-source.tar.gz SHA256SUMS.txt --clobber
  release_id=$(gh api --paginate "repos/$repo/releases?per_page=100" |
    jq -ser --arg tag "$tag" --arg marker "$marker" '
      [.[][] | select(.draft and .tag_name == $tag and (.body | contains($marker))) | .id] |
      select(length == 1) | .[0]')
  gh api "repos/$repo/releases/$release_id" > public-assets.json
  verify_assets
  gh release edit "$tag" --draft=false "${prerelease[@]}"
fi

# O feed anuncia somente arquivos que o GitHub já publicou com a soma esperada.
gh api "repos/$repo/releases/tags/$tag" > public-assets.json
jq -e '.draft == false' public-assets.json >/dev/null
verify_assets
updates='{}'
for apk in "${assets[@]}"; do
  url="https://github.com/$repo/releases/download/$tag/$apk"
  asset=$(jq -cer --arg name "$apk" --arg url "$url" '
    select(.draft == false) | .assets[] |
    select(.name == $name and .browser_download_url == $url and
      (.digest | test("^sha256:[0-9a-f]{64}$")) and .size > 0 and .size < 2147483648)
  ' public-assets.json)
  sha=$(jq -er '.digest | sub("^sha256:"; "")' <<< "$asset")
  size=$(jq -er '.size' <<< "$asset")
  id=com.nixdesk.app
  if [[ $apk == NIX-Teste-* ]]; then id=com.nixdesk.app.teste; fi
  updates=$(jq -c --arg id "$id" --arg version "$version" --arg url "$url" --arg sha "$sha" \
    --argjson build "$build" --argjson size "$size" \
    '.[$id] = {version:$version, versionCode:$build, apkUrl:$url, sha256:$sha, size:$size}' <<< "$updates")
done

feed="repos/$repo/contents/android-updates.json"
for attempt in 1 2 3 4 5; do
  gh api "$feed?ref=main" > public-feed.json
  current=$(jq -er '.content' public-feed.json | base64 --decode)
  updated=$(jq -c --argjson updates "$updates" \
    'reduce ($updates | to_entries[]) as $item (.;
      if ((.[$item.key].versionCode // 0) < $item.value.versionCode) then .[$item.key] = $item.value
      else . end)' <<< "$current")
  if [[ $(jq -c . <<< "$current") == "$updated" ]]; then exit 0; fi
  jq -n --arg sha "$(jq -er '.sha' public-feed.json)" \
    --arg content "$(jq . <<< "$updated" | base64 -w0)" --arg message "Atualiza o canal Android para $tag" \
    '{sha:$sha,content:$content,message:$message,branch:"main"}' > public-feed-write.json
  if gh api --method PUT "$feed" --input public-feed-write.json --silent; then exit 0; fi
  sleep "$attempt"
done
printf 'Não foi possível atualizar o índice público de APKs.\n' >&2
exit 1
