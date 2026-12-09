==========================================================
5.2 Multiple routes and page navigation
==========================================================
AIM: Create multiple routes and navigate between pages in Express JS.

REQUIREMENTS: Node.js + npm.

STEP 1 - OPEN THIS FOLDER IN VS CODE (Ubuntu)
   Option A: open a terminal, go to this folder and type:   code .
   Option B: VS Code > File > Open Folder > choose this folder
   Then open the terminal inside VS Code:  Terminal > New Terminal

STEP 2 - RUN (copy and paste these commands into the VS Code terminal, one line at a time)
npm install
node server2.js

Then open this in the browser:  http://localhost:3000

EXPECTED OUTPUT
Terminal:  server started...
Browser (localhost:3000):  "This is Main Page" + link "Goto Home Page"
  -> "This is Home Page" + link "Goto Dashboard Page"
  -> "This is Dashboard Page" + link "Goto Main Page"
