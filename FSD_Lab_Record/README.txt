==========================================================
FULL STACK DEVELOPMENT LAB (U21PC582CT) - RUNNABLE EXPERIMENTS
==========================================================
One folder per experiment. Each folder has a README.txt with:
  - commands to copy and paste (Ubuntu / VS Code terminal)
  - the expected output

FOLDERS
  Part-I_React/              1.1 ... 1.7.2   (create-react-app projects)
  Part-II_NodeJS/            2.1 ... 2.6
  Part-III_MongoDB/          3.1, 3.2
  Part-IV_NodeJS_MongoDB/    4.1 ... 4.4
  Part-V_ExpressJS/          5.1 ... 5.4
  Part-VI_Flask/             6.1 ... 6.4
  Part-VII_Flask_MongoDB/    7.1 ... 7.4

HOW TO RUN ANY EXPERIMENT (Ubuntu)
  1. Copy the experiment folder to the laptop.
  2. Open it in VS Code (terminal: code .  OR  File > Open Folder).
  3. Open Terminal > New Terminal in VS Code.
  4. Run the commands from that folder's README.txt  (npm install / pip install first, then run).

MONGODB PARTS (3, 4, 7): start the server first
  sudo service mongod start

PORTS: React 3000 | Node http / Express 3000 | Flask 5000 (6.4 uses 5001)
  Stop any running program with  Ctrl + C
