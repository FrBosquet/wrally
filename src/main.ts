import "./style.css";

const canvas = document.querySelector<HTMLCanvasElement>("#webgl");

if (canvas) {
  // get canvas context
  const context = canvas.getContext("webgl");
  if (context) {
    // set canvas background color to gray
    context.clearColor(0.2, 0.2, 0.2, 1);
    context.clear(context.COLOR_BUFFER_BIT);


  }
}

