#!/bin/bash

WATCH_DIR="/data"
inotifywait -m -r \
-e close_write \
-e moved_to \
--format '%w%f' "$WATCH_DIR" |

while read FILE
do
    echo "New file detected: $FILE"

   node realtime-upload.js "$FILE"

done
