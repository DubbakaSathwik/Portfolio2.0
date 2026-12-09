==========================================================
1.6 React JS Events
==========================================================
AIM: Develop a ReactJS application that performs arithmetic operations using events.

REQUIREMENTS: Node.js + npm (already installed on the exam laptop).

STEP 1 - OPEN THIS FOLDER IN VS CODE (Ubuntu)
   Option A: open a terminal, go to this folder and type:   code .
   Option B: VS Code > File > Open Folder > choose this folder
   Then open the terminal inside VS Code:  Terminal > New Terminal

STEP 2 - RUN (copy and paste these commands into the VS Code terminal, one line at a time)
npm install
npm start

The browser opens automatically at:  http://localhost:3000   (if not, open that address yourself)

--- ALTERNATIVE: build it from scratch exactly like the record ---
(run from the folder that CONTAINS this experiment folder)
npx create-react-app event-demo
cd event-demo
cp -r ../1.6_Events/src/. src/
npm start

If npm start shows an error like "react-refresh/runtime.js ... falls outside of the project src/", fix it with:
npm pkg set overrides.react-refresh=0.11.0
rm -rf node_modules package-lock.json
npm install
npm start

EXPECTED OUTPUT
Two text boxes and Add/Subtract/Multiply/Divide buttons; the result is shown below.
