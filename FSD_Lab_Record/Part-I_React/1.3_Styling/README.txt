==========================================================
1.3 Styling of React JS
==========================================================
AIM: Develop a ReactJS application that demonstrates CSS styling (inline, external, CSS module).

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
npx create-react-app styling-demo
cd styling-demo
cp -r ../1.3_Styling/src/. src/
npm start

If npm start shows an error like "react-refresh/runtime.js ... falls outside of the project src/", fix it with:
npm pkg set overrides.react-refresh=0.11.0
rm -rf node_modules package-lock.json
npm install
npm start

EXPECTED OUTPUT
Red inline H1, a blue bisque bordered paragraph, and a dark-magenta H2 with a dotted yellow border.
