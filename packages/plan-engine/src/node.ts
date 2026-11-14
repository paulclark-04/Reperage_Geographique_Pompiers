/**
 * Point d'entrée NODE (CLI, tests) : configure le chargement d'OpenCV via
 * `require`, puis réexporte l'API commune.
 */
import { createRequire } from "node:module";
import { setOpenCvProvider } from "./cv/opencv";

const require = createRequire(import.meta.url);
setOpenCvProvider(async () => ({ cv: require("@techstark/opencv-js") }));

export * from "./index";
