import {
  ArrowUpRight,
  FileText,
  FolderOpen,
  Layers,
  Upload,
  Download,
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
    "Keep field notes, spreadsheets and reports in a folder for each project.",
  ],
  [
    Upload,
    "Upload",
    "your documents",
    "Add PDFs, spreadsheets and notes to the folder where you need them.",
  ],
  [
    Download,
    "Download",
    "your files",
    "Open a folder and download the document you need.",
  ],
];

const questions = [
  [
    "Which files can I upload?",
    "Docly accepts PDF, DOCX, XLSX, CSV and TXT files up to 50 MiB each.",
  ],
  [
    "Can two files have the same name?",
    "Yes, in different folders. Within a folder, choose a unique name for each file.",
  ],
  [
    "What happens when I delete a file?",
    "Deleting a file permanently removes it from storage.",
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
            Your files.
            <br />
            One <span>workspace.</span>
          </h1>
          <p>
            Upload documents, organize them by project and download them when
            you need them.
          </p>
          <Start />
          <Preview />
        </section>
        <section id="features">
          <div className="badge">How it works</div>
          <h2>From upload to download</h2>
          <p className="intro">Keep each project’s files in one place.</p>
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
                      <div>
                        <FileText />
                        Field notes.pdf · v1
                      </div>
                      <div>
                        <Upload />
                        Field notes.pdf · v2
                      </div>
                    </>
                  ) : (
                    <div>
                      <Download />
                      Water samples.csv · 84 KB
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
            <p>One place for your files and folders.</p>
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
        © {new Date().getFullYear()} Docly
      </footer>
    </>
  );
}
