#!/bin/bash
# usage: story.sh W H tag -> moments along each of the four clips, with the words, as sheets /tmp/pg/d/<tag>_<clip>.jpg
W=$1; H=$2; TAG=$3; if [ $W -lt $H ]; then SC=312; COLS=10; else SC=640; COLS=4; fi
T0="1.5 4.5 8 12 13.6 15.9 17.6 21.5"
T1="1.5 4.2 7.5 10.2 10.95 12.4 13.2 15.5 19.5 23.6 25.1 27.3 29.3"
T2="1.5 3.2 6 8.5 10 11.4 14.6 17.4 19.3 22"
T3="1.5 4.5 7.5 11 13.2 15 17 19 21.4 22.2 24.5 26.5"
for i in 0 1 2 3; do v="T$i"; items=""; for t in ${!v}; do items="$items $i:$t"; done
  SCALE=$SC timeout 600 python3 clip.py /tmp/pg/d/${TAG}_$i.jpg $W $H $COLS $items 2>&1 | grep "sheet\|rror\|PAGE"; done
