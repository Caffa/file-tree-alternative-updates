# Build and send file-tree-alternative-fork plugin to novel & zettelpublish vaults
npm run build

# create the distribution directory
mkdir -p file-tree-alternative-fork

# copy the built files into it
cp dist/main.js file-tree-alternative-fork
cp manifest.json file-tree-alternative-fork
cp styles.css file-tree-alternative-fork

# send to my novel writing vault
cp -r file-tree-alternative-fork /Users/caffae/Notes/Novel-Writing/.obsidian/plugins/
cp -r file-tree-alternative-fork "/Users/caffae/Notes/ZettelPublish (Content Creator V2 April 2025)/.obsidian/plugins/"
cp -r file-tree-alternative-fork "/Users/caffae/Notes/Journal/.obsidian/plugins/"
cp -r file-tree-alternative-fork "/Users/caffae/Notes/TestPlugin/.obsidian/plugins/"

echo "Updated file-tree-alternative-fork plugin in novel writing, journal, zettelpublish and testplugin folders"
