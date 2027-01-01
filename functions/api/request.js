import handler from "../../api/request.js";
import { adapt } from "../adapt.js";

export const onRequest = adapt(handler);
