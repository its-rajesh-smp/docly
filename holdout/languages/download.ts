import { writeFileSync } from "node:fs";
const azure =
  "https://raw.githubusercontent.com/Azure-Samples/cognitive-services-sample-data-files/master/ComputerVision/Images/";
for (const [file, url] of Object.entries({
  "digits.png":
    "https://raw.githubusercontent.com/opencv/opencv/4.x/samples/data/digits.png",
  "eurotext.png":
    "https://raw.githubusercontent.com/tesseract-ocr/tessdoc/main/images/eurotext.png",
  "printed_text.jpg": azure + "printed_text.jpg",
  "handwritten_text.jpg": azure + "handwritten_text.jpg",
})) {
  const response = await fetch(url);
  if (!response.ok) throw Error(file + " " + response.status);
  writeFileSync(file, Buffer.from(await response.arrayBuffer()));
}
