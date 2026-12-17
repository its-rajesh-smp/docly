import {
  ArrowUpRight,
  FileText,
  FolderOpen,
  Layers,
  MessagesSquare,
  BookOpen,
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
    BookOpen,
    "Check",
    "the source",
    "Use the file name and page number in a citation to check the original wording.",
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
    "How do I check an answer?",
    "Look for the sources under the reply. Open the cited file and check the page when one is listed.",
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
            Find the <span>source.</span>
          </h1>
          <p>
            Chat with a folder of documents and see where each answer comes
            from.
          </p>
          <Start />
          <Preview />
        </section>
        <section id="features">
          <div className="badge">How it works</div>
          <h2>From folder to footnote</h2>
          <p className="intro">
            Keep the question, the answer and the evidence together.
          </p>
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
                      Water samples.pdf ? 4<hr />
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
