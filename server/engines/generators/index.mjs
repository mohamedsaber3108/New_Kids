// T019 (P-37): every generator module of the server, by id. A module is wrapped by defineGenerator, which checks the interface.
import {defineGenerator} from './framework.mjs';
import * as placeValue from './math/place_value.mjs';
import * as addSubModels from './math/add_sub_models.mjs';
import * as multArrays from './math/mult_arrays.mjs';
import * as fractionCompare from './math/fraction_compare.mjs';
import * as fractionAddLike from './math/fraction_add_like.mjs';
import * as decimalPlace from './math/decimal_place.mjs';
import * as barModelWord from './math/bar_model_word.mjs';
import * as linearEquation from './math/linear_equation.mjs';
import * as codeMaze from './code/maze.mjs';
import * as codePredictOutput from './code/predict_output.mjs';
import * as codeDebugFix from './code/debug_fix.mjs';

export const GENERATORS = Object.freeze([placeValue, addSubModels, multArrays, fractionCompare, fractionAddLike, decimalPlace, barModelWord, linearEquation, codeMaze, codePredictOutput, codeDebugFix].map(defineGenerator));
export const GENERATOR_BY_ID = new Map(GENERATORS.map(g => [g.meta.id, g]));
/** The generators that serve one skill. */
export const generatorsForSkill = skillId => GENERATORS.filter(g => g.meta.skills.includes(skillId));
