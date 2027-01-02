import handler from "../../api/estimate.js";
import { adapt } from "../adapt.js";

export const onRequest = adapt(handler);
