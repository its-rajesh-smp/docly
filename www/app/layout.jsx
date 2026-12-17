import localFont from "next/font/local";
import "./style.css";
const inter = localFont({
  src: "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
});
export const metadata = {
  title: "Docly — Chat with your documents",
  description:
    "Organize documents in folders and ask questions with citations.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body className={inter.className}>{children}</body>
    </html>
  );
}
