import fs from "node:fs";

fs.rmSync("dist", { recursive: true, force: true });
fs.mkdirSync("dist/static", { recursive: true });

fs.cpSync("web", "dist/static", { recursive: true });
fs.copyFileSync("web/index.html", "dist/index.html");

console.log("The Finger Breakers: static deployment ready.");