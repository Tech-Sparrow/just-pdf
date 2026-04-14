export const RENDER_SCALE = 1.5;

export type Tool =
  | "select"
  | "text"
  | "image"
  | "signature"
  | "whiteout"
  | "highlight"
  | "rect"
  | "circle"
  | "line";

interface BaseElement {
  id: string;
  pageIndex: number;
  x: number; // px on rendered canvas
  y: number;
  width: number;
  height: number;
}

export interface TextElement extends BaseElement {
  type: "text";
  content: string;
  fontSize: number; // PDF points
  fontFamily: "Helvetica" | "Times-Roman" | "Courier";
  color: string;
  bold: boolean;
  italic: boolean;
  /**
   * When this element was created by clicking on existing PDF text,
   * store the original text bounds (in canvas px) so applyChanges can
   * white-out the original before drawing the replacement text.
   * No separate WhiteoutElement is needed.
   */
  replaceOriginal?: { x: number; y: number; width: number; height: number };
}

export interface ImageElement extends BaseElement {
  type: "image";
  src: string; // base64 data URL
}

export interface SignatureElement extends BaseElement {
  type: "signature";
  src: string; // base64 PNG data URL
}

export interface WhiteoutElement extends BaseElement {
  type: "whiteout";
}

export interface HighlightElement extends BaseElement {
  type: "highlight";
  color: string; // hex
}

export interface RectElement extends BaseElement {
  type: "rect";
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
}

export interface CircleElement extends BaseElement {
  type: "circle";
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
}

export interface LineElement extends BaseElement {
  type: "line";
  strokeColor: string;
  strokeWidth: number;
}

export type EditElement =
  | TextElement
  | ImageElement
  | SignatureElement
  | WhiteoutElement
  | HighlightElement
  | RectElement
  | CircleElement
  | LineElement;

export interface PageDimensions {
  renderedWidth: number;
  renderedHeight: number;
  pdfWidth: number;
  pdfHeight: number;
}

export interface TextSettings {
  fontSize: number;
  fontFamily: "Helvetica" | "Times-Roman" | "Courier";
  color: string;
  bold: boolean;
  italic: boolean;
}

export interface ShapeSettings {
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
}
