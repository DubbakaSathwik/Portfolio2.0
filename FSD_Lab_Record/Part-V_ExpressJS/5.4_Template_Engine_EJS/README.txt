==========================================================
5.4 Template engine: EJS
==========================================================
AIM: Demonstrate the EJS template engine with Express JS.

REQUIREMENTS: Node.js + npm.

STEP 1 - OPEN THIS FOLDER IN VS CODE (Ubuntu)
   Option A: open a terminal, go to this folder and type:   code .
   Option B: VS Code > File > Open Folder > choose this folder
   Then open the terminal inside VS Code:  Terminal > New Terminal

STEP 2 - RUN (copy and paste these commands into the VS Code terminal, one line at a time)
npm install
node templateserver.js

Then open this in the browser:  http://localhost:3000

NOTES
Folder structure

templateserver.js
views/index.ejs

EXPECTED OUTPUT
Browser (localhost:3000):
  Example of Template Engine Using EJS
  Displaying Employee Details
  Employee ID=1234
  Employee Name=John
  Employee Salary=7000
  Employee Job=Clerk
  Employee Address=Delhi
