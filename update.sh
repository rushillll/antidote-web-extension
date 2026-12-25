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

    git fetch --quiet --prune origin
    git rev-parse --quiet --verify "origin/$branch" > /dev/null || {
        echo "There is no version called $branch. It may already be merged: run ./update.sh on its own."
        exit 1
    }

    if [ -n "$(git status --porcelain)" ]; then
        git add --all
        git stash push --quiet --message "Before updating to $branch"
        echo "Your local changes were set aside. See them with: git stash show -p"
    fi

    git checkout --quiet --detach "origin/$branch"
    echo "Antidote is now at: $(git log -1 --format=%s)"
    echo "In Firefox, open about:debugging#/runtime/this-firefox and press Reload next to Antidote."
    exit
}

main "$@"
