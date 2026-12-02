kirocrew app install https://github.com/tilaboy/Graveyard-BBS.git --subdirectory app
kirocrew app enable graveyard-bbs     # trust prompt: answer yes

git clone https://github.com/tilaboy/Graveyard-BBS.git && cd Graveyard-BBS
npm ci
node packages/server/bin/graveyard.mjs serve    # add `seed demo` first for sample threads
