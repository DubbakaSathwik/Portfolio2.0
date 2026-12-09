# Full Stack Development Lab (U21PC582CT) - Runnable Experiments

One folder per experiment. Open the folder in VS Code (or a Linux terminal) and follow its `README.md`.

| Part | Folder | Needs |
|---|---|---|
| I - React JS (1.1-1.7.2) | `Part-I_React/` | Node.js |
| II - Node JS (2.1-2.6) | `Part-II_NodeJS/` | Node.js |
| III - MongoDB (3.1-3.2) | `Part-III_MongoDB/` | MongoDB, mongosh, Compass |
| IV - Node JS + MongoDB (4.1-4.4) | `Part-IV_NodeJS_MongoDB/` | Node.js + MongoDB |
| V - Express JS (5.1-5.4) | `Part-V_ExpressJS/` | Node.js |
| VI - Flask (6.1-6.4) | `Part-VI_Flask/` | Python 3 |
| VII - Flask + MongoDB (7.1-7.4) | `Part-VII_Flask_MongoDB/` | Python 3 + MongoDB |

## One-time installs (Ubuntu / Linux)
```bash
sudo apt update
sudo apt install -y nodejs npm python3 python3-venv python3-pip
```
MongoDB: follow https://www.mongodb.com/docs/manual/administration/install-on-linux/ then `sudo service mongod start`.

## Notes
- React experiments use **Vite** (instead of the deprecated `create-react-app`): same source files, but `npm install && npm start` is all you need.
- `node_modules` / `venv` are not included - each README's first step installs them.
