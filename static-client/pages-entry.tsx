import { createRoot } from "react-dom/client";
import App from "../app/MeetingApp";
import "../app/globals.css";

createRoot(document.getElementById("root")!).render(
  <App api="https://itogi-meeting-notes.artful-aphid-6792.chatgpt.site/api/summarize" />
);

