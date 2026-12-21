// T019 (P-37): small helpers the math generators share. Numbers are written with Western digits (the style guide), the same in Arabic and English.
import {create, all} from 'mathjs';
import Fraction from 'fraction.js';
import {scoreChoice} from '../framework.mjs';

/** mathjs without the unit and matrix noise: only what a solver needs. */
export const math = create(all, {});

/** The same text in both languages (numbers and symbols). */
export const same = text => ({ar: String(text), en: String(text)});
export const bi = (ar, en) => ({ar, en});
/** 1234567 -> "1,234,567" for a number with five or more digits; shorter numbers stay plain. */
export const fmt = n => (Math.abs(n) >= 10000 ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : String(n));

/** The canonical value of a fraction (reduced) and its shown text (as written, not reduced). */
export const fracCanon = (n, d) => new Fraction(n, d).toFraction();
export const fracText = (n, d) => n + '/' + d;

/** The check of every generator in this folder: the answer is the letter of an option. */
export const check = (key, answer) => scoreChoice(key, answer);

/** Number the way a solver prints it, so "7" and "7.0" are one value. */
export const canonNumber = n => String(Number(n));
