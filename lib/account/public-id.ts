import { randomInt } from "node:crypto";
import {
  PUBLIC_ID_ALPHABET,
  PUBLIC_ID_BODY_LENGTH,
  PUBLIC_ID_PREFIX,
} from "@/lib/account/rules";

/** Make a readable, unique public account ID such as Z2-7K3M9Q2P. */
export function generatePublicId(): string {
  let body = "";
  for (let index = 0; index < PUBLIC_ID_BODY_LENGTH; index += 1) {
    body += PUBLIC_ID_ALPHABET[randomInt(0, PUBLIC_ID_ALPHABET.length)];
  }
  return `${PUBLIC_ID_PREFIX}${body}`;
}
