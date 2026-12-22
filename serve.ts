import { createApp, openDb } from "./api/app";
createApp({ db: openDb(":memory:"), sharesPerHour: 3, webRoot: "web/dist" }).listen(4599, "127.0.0.1", () => console.log("up"));
