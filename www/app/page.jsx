import {
  ArrowUpRight,
  FileText,
  FolderOpen,
  Layers,
  MessagesSquare,
  ChartColumn,
  Plus,
} from "lucide-react";
import Preview from "./Preview";
import Nav from "./Nav";
const app = (
  process.env.NEXT_PUBLIC_APP_URL || "http://localhost:5173"
).replace(/\/$/, "");
const features = [
  [
    FolderOpen,
    "Organize",
    "by project",
    "Keep briefs, notes and reports in a folder so you can ask about one project at a time.",
  ],
  [
    MessagesSquare,
    "Ask",
    "across files",
    "Compare details from text, tables and images in the same folder.",
  ],
  [
    ChartColumn,
    "Compare",
    "the numbers",
    "Ask how measurements differ across sites, dates or reports.",
  ],
];
const questions = [
  [
    "Which files does a chat use?",
    "Docly looks through the files that are ready in the folder you have open.",
  ],
  [
    "Can I download my files?",
    "Yes. Open the folder and use the download action beside the file.",
  ],
  [
    "Can I ask a follow-up question?",
    "Yes. Keep chatting in the same thread to build on your earlier questions.",
  ],
];
function Start() {
  return (
    <a className="button" href={app + "/sign-up"}>
      Get started <ArrowUpRight size={17} />
    </a>
  );
}
export default function Home() {
  return (
    <>
      <Nav app={app} />
      <main>
        <section id="overview">
          <img
            className="landscape"
            src="/cove.webp"
            alt=""
            fetchPriority="high"
          />
          <h1>
            Ask your files.
            <br />
            Find <span>answers.</span>
          </h1>
          <p>
            Explore text, tables and images across the documents in a folder.
          </p>
          <Start />
          <Preview />
        </section>
        <section id="features">
          <div className="badge">How it works</div>
          <h2>From folder to conversation</h2>
          <p className="intro">Keep your files and conversations together.</p>
          <div className="cards">
            {features.map(([Icon, verb, title, copy], i) => (
              <article key={verb}>
                <Icon size={26} />
                <h3>
                  <b>{verb}</b> {title}
                </h3>
                <p>{copy}</p>
                <div className="sample">
                  {i === 0 ? (
                    <>
                      <div>
                        <FolderOpen />
                        Coastal survey
                      </div>
                      <div>
                        <FileText />
                        Field notes.pdf
                      </div>
                      <div>
                        <FileText />
                        Water samples.pdf
                      </div>
                    </>
                  ) : i === 1 ? (
                    <>
                      <div className="bubble">How clear was the water?</div>
                      <div>Visibility reached 8.2 m.</div>
                    </>
                  ) : (
                    <div className="excerpt">
                      <FileText />
                      Visibility in metres
                      <hr />
                      North Cove<mark>8.2 m</mark>
                      <hr />
                      East Bay<mark>5.6 m</mark>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
        <section id="faq">
          <div className="badge">FAQ</div>
          <h2>Common questions</h2>
          <div className="answers">
            {questions.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus size={18} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer>
        <div className="bottom">
          <div>
            <a className="brand" href="#overview">
              <Layers />
              Docly
            </a>
            <p>Organize your files and ask questions across them.</p>
          </div>
          <div>
            <strong>Product</strong>
            <a href="#features">Features</a>
            <a href="#faq">FAQ</a>
          </div>
          <div>
            <strong>Workspace</strong>
            <a href={app + "/sign-in"}>Sign in</a>
            <a href={app + "/sign-up"}>Create account</a>
          </div>
        </div>
        <div className="word" aria-hidden="true">
          Docly
        </div>
        ? {new Date().getFullYear()} Docly
      </footer>
    </>
  );
}
