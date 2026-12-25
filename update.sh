#!/bin/bash
# Gets the latest Antidote.
#
#   ./update.sh            the latest merged version
#   ./update.sh <branch>   a version that is still being reviewed
#
# Local changes are set aside with "git stash", never deleted.
set -euo pipefail

main() {
    cd "$(dirname "$0")"
    local branch="${1:-main}"
    local project=Antidote.xcodeproj/project.pbxproj
    local signing=Config/Local.xcconfig

    git fetch --quiet --prune origin
    git rev-parse --quiet --verify "origin/$branch" > /dev/null || {
        echo "There is no version called $branch. It may already be merged: run ./update.sh on its own."
        exit 1
    }

    # Xcode saves the signing team in the project file. Keep it in a file that updates don't touch.
    local team
    team=$(grep -m1 -oE 'DEVELOPMENT_TEAM = [A-Z0-9]{10}' "$project" || true)
    if [ -n "$team" ]; then
        mkdir -p Config
        echo "$team" > "$signing"
    fi

    if [ -n "$(git status --porcelain)" ]; then
        # Versions before this script do not ignore the signing file, so leave it out by name.
        git add --all
        git reset --quiet -- "$signing"
        git stash push --quiet --message "Before updating to $branch"
        echo "Your local changes were set aside. See them with: git stash show -p"
    fi

    git checkout --quiet --detach "origin/$branch"
    echo "Antidote is now at: $(git log -1 --format=%s)"
    echo "In Firefox, open about:debugging#/runtime/this-firefox and press Reload next to Antidote."
    exit
}

main "$@"
