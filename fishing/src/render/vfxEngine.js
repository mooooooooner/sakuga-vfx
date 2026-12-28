// Studio-grade Canvas 2D Sakuga Anime VFX Engine
// Zero-dependency ES module providing:
//   1. Pure stateless cel-shaded Japanese anime drawing primitives (Trigger / CloverWorks / Shinkai style)
//   2. Stateful StageVFXEngine with bounded pools, hit-stop, camera shake, and in-canvas Impact Frames
// Strictly confined to the stage canvas — zero global DOM / window.SakugaFX usage.

// ═══════════════════════════════════════════════════════════════════════════
//  1. CONSTANTS, MATH & DETERMINISTIC PROCEDURAL HELPERS
// ═══════════════════════════════════════════════════════════════════════════

export const INK = '#1d1a4a';
export const TAU = Math.PI * 2;

export const clamp = (v, a = 0, b = 1) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return a;
  return n < a ? a : n > b ? b : n;
};
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOutCubic = (t) => {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
};
export const easeInCubic = (t) => {
  const u = clamp(t, 0, 1);
  return u * u * u;
};
export const easeOutBack = (t) => {
  const u = clamp(t, 0, 1) - 1;
  return 1 + 2.70158 * u * u * u + 1.70158 * u * u;
};

/** Fast deterministic pseudo-random in [0, 1) for flicker-free procedural Sakuga shapes. */
export function hash2(x, y) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}

const _rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

/** Darken or lighten a #rgb/#rrggbb color deterministically for automatic cel shading. */
function _tintHex(hex, factor = 0.62, fallback = '#2b9cd8') {
  if (typeof hex !== 'string' || hex[0] !== '#') return fallback;
  let h = hex.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  if (h.length !== 6) return fallback;
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return fallback;
  const r = clamp(Math.round(((n >> 16) & 255) * factor), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * factor), 0, 255);
  const b = clamp(Math.round((n & 255) * factor), 0, 255);
  return `rgb(${r},${g},${b})`;
}

function _isTranslucentColor(c) {
  return typeof c === 'string' && (c.startsWith('rgba') || c.startsWith('hsla') || c === 'transparent');
}

// ═══════════════════════════════════════════════════════════════════════════
//  2. TRACED CALLIGRAPHY WORDS (exact vector paths from core.js)
// ═══════════════════════════════════════════════════════════════════════════

const WORDS = {
  don: [520, 297, 'M3 290C4 287 6 283 7 281C9 277 18 252 19 248C20 246 19 246 15 250C13 253 11 255 11 254C12 253 15 242 19 230C24 218 30 195 34 180C38 165 43 144 46 133C49 122 51 113 51 113C50 113 50 110 51 107C52 104 52 98 52 94C53 86 57 69 63 54C69 41 69 40 70 41C71 42 72 42 74 40L76 38L75 40C75 43 76 42 85 34C90 28 94 24 95 24C95 24 94 27 92 30C87 40 88 40 100 28C106 22 111 18 111 18C111 18 110 20 109 22C107 28 108 28 114 23C123 15 124 15 122 19C120 21 120 22 121 21C124 20 132 14 136 10C141 5 141 5 136 14C132 23 132 23 135 23C136 22 136 22 135 24C133 29 131 36 132 36C132 36 133 35 135 34C136 32 138 31 138 31C138 31 136 39 132 48C123 71 97 147 98 148C98 148 101 147 105 145C108 144 116 141 122 138C128 136 141 131 150 128C179 117 232 98 234 98C235 98 233 101 229 104C226 108 223 111 223 111C224 111 222 114 219 117C213 124 213 124 216 123C218 123 218 124 214 128C209 133 205 139 204 142C203 143 203 143 205 142C208 140 208 141 204 147C201 150 200 152 201 152C204 151 203 152 197 159C193 163 192 166 194 166C196 166 192 169 182 173C176 175 172 177 170 176C169 176 166 177 163 178C157 180 144 185 143 185C143 185 143 184 144 184C144 183 144 183 143 183C142 183 137 185 132 186C122 189 99 198 90 201L85 204L80 216C73 232 61 258 59 261C57 263 57 263 58 258L58 252L55 255C54 256 52 259 51 260C50 261 49 262 50 261C51 258 48 261 43 267C37 274 36 274 39 268C40 265 41 262 41 262C41 261 36 266 29 273C23 280 18 285 17 285C17 284 18 282 19 279C23 271 22 272 14 281C10 286 5 291 4 292L1 296L3 290ZM223 274C222 274 221 273 220 273C219 273 218 272 218 271C218 266 214 260 212 260C211 261 210 260 210 258C208 251 208 247 208 247C208 246 208 246 207 246C207 246 206 243 207 239C207 234 207 232 206 232C205 233 205 232 206 227C207 225 210 222 214 218C222 213 223 212 220 217C218 221 220 220 233 211C244 203 247 201 243 205C242 207 241 208 241 208C242 210 296 172 333 144C343 137 352 131 353 130C356 129 382 110 397 98C403 94 408 90 408 90C408 91 403 99 397 107C393 112 393 116 396 111C397 111 398 110 398 110C398 111 394 116 390 122C379 135 379 136 382 134C384 133 384 133 383 134C379 140 373 148 372 149C371 151 371 151 381 143C385 140 388 138 389 138C389 138 386 142 382 147C378 151 375 155 375 156C377 158 353 182 344 189C342 191 332 199 323 206C304 222 280 241 277 242C276 242 273 244 269 247C259 255 226 276 225 276C225 276 224 275 223 274ZM373 264C372 264 372 263 372 262C372 261 371 259 370 259C369 257 369 257 370 252C373 244 372 243 370 246C366 249 366 248 369 243C373 237 378 226 378 225C378 222 386 217 398 211C411 204 415 202 413 204C412 205 412 206 412 207C413 207 429 203 432 202C434 201 435 200 429 212C425 222 425 222 432 217C436 214 436 214 428 226C424 231 420 238 418 242L414 249L403 255C397 258 391 261 389 263C384 266 384 266 385 263C385 261 383 261 378 264C375 265 374 265 373 264ZM392 199C392 196 438 54 441 46C444 41 453 28 458 23C463 18 463 18 462 21C461 23 460 25 459 27L458 29L461 27C462 26 467 22 470 19C477 13 477 13 473 21C471 24 470 27 470 27C471 27 476 24 483 20C496 12 497 11 495 14C491 17 494 16 505 9C512 5 517 2 517 2C518 2 515 6 512 10C507 17 500 29 502 29C502 29 504 28 506 26C509 25 511 23 512 23C514 22 514 21 507 32C499 44 497 49 502 44C505 41 504 44 498 55C488 70 483 79 477 92C473 98 470 103 470 104C467 107 455 132 456 131C460 128 459 131 450 145C446 153 438 166 434 174C425 190 425 191 426 184L426 179L420 184C416 188 412 191 411 193C409 196 408 194 410 189C411 185 410 185 405 191C403 193 401 195 401 194C402 191 401 192 396 196C394 199 392 200 392 199ZM226 147C228 140 228 140 226 141C225 141 225 140 227 136C232 128 235 122 234 121C234 120 235 118 237 115C245 103 245 103 242 104C241 105 241 104 244 102C250 96 260 88 264 87C268 86 282 87 281 88C281 89 283 89 285 89C287 89 289 90 289 90C289 91 294 92 299 94C304 95 309 96 309 97C310 98 319 102 325 102C331 103 331 103 326 108C325 110 323 113 323 113C323 114 320 118 316 121C312 125 309 129 309 129C310 129 307 132 304 136L299 142L290 142C279 141 265 142 245 148C235 150 226 152 225 153L223 153L226 147ZM133 121C133 103 157 28 160 39C160 41 161 41 166 35C173 28 174 28 173 32C171 36 172 36 180 32C184 30 188 28 188 29C189 29 192 28 195 26C201 22 202 22 199 29C197 31 196 36 195 39C192 46 167 99 165 101C164 102 164 102 164 100C164 99 163 100 158 104C153 109 153 109 153 107L153 104L149 107C147 108 143 112 139 116C136 120 133 122 133 121ZM180 104C180 97 192 64 203 43C210 29 220 16 218 22L218 25L225 21C231 16 233 15 231 18C226 25 230 23 245 13C251 10 255 7 255 8C255 8 253 12 251 15C246 22 245 25 248 22C251 20 250 22 246 30C241 38 240 39 243 38C245 37 245 36 228 62C212 85 208 91 209 87C209 85 208 84 207 86C206 86 204 88 202 90L198 93L199 90C200 87 198 88 188 98C184 102 180 105 180 104Z'],
  gogo: [520, 288, 'M1 284C1 281 1 274 1 268L2 257L15 253C22 250 32 247 37 246C42 245 46 244 46 243C47 243 50 217 49 216C48 215 31 222 19 228C4 235 6 235 6 231C7 229 7 229 6 229C4 230 4 231 6 220C8 215 9 208 10 206C10 202 10 201 13 201C15 200 24 197 34 194C43 190 51 187 52 187C52 187 52 189 52 192C52 198 53 199 60 196C66 193 79 190 80 190C80 191 79 198 77 207C73 225 70 242 70 254C69 263 72 261 44 270C28 275 18 279 1 288C0 288 0 286 1 284ZM84 281C84 280 85 273 87 263C88 254 89 245 89 243L88 239L102 234C109 232 122 228 129 226C136 224 143 222 143 222C143 221 149 189 149 187C149 185 148 186 133 192C119 197 105 204 97 209L93 211L93 207C94 203 94 202 93 203C91 203 91 202 93 198C98 186 102 173 102 169C102 167 103 166 103 166C109 164 125 159 137 154C145 151 151 149 152 149C152 149 153 152 154 156C154 160 154 163 155 163C155 163 159 161 164 159C171 156 190 152 191 153C191 153 189 164 185 178C179 205 174 231 174 240L174 245L163 248C157 250 148 253 142 255C131 258 101 271 90 278C85 281 84 281 84 281ZM191 269C191 268 192 260 193 251C195 241 196 230 196 225L196 217L200 216C203 215 217 211 233 206C249 200 263 196 265 196C267 195 268 194 269 194C269 193 276 149 276 148C275 147 241 160 230 166C226 168 219 172 214 175C201 182 202 183 205 165C206 159 208 147 209 140L211 126L215 125C217 125 231 121 247 116C263 110 276 106 278 106C280 105 280 105 281 114C281 122 281 123 283 123C284 122 289 120 294 118C307 113 327 109 327 112C327 113 324 125 321 139C312 173 305 212 307 219L307 223L298 226C293 228 283 231 276 232C259 237 209 259 196 267C192 269 192 269 191 269ZM321 255C321 253 333 202 333 201C334 201 333 199 332 197C330 192 331 191 338 191C342 190 357 187 372 184C387 180 404 176 410 175C415 174 420 173 420 172C421 172 433 117 433 115C433 113 430 114 418 118C396 124 369 136 353 146C348 150 344 152 343 152C343 151 343 148 344 144C346 137 346 136 343 138C340 139 340 139 344 124C349 108 352 94 352 88C352 83 353 81 356 81C359 81 381 75 402 69C421 63 436 59 437 59C437 60 437 65 438 70C438 76 439 81 439 82C440 82 446 80 454 77C466 72 469 72 481 70C500 68 498 68 496 73C496 76 493 84 491 92C489 99 485 112 483 119C478 132 470 167 469 178C468 182 467 187 466 191C465 195 465 200 465 203L464 209L455 211C450 212 441 215 435 216C429 218 420 221 415 223C395 228 372 237 353 246C332 257 332 257 332 254C333 251 331 251 326 254C322 257 321 258 321 255ZM55 179L56 164L64 160C69 158 74 156 74 157C74 157 73 164 71 173L67 188L62 191C59 193 56 194 56 194C55 194 55 187 55 179ZM72 188C72 186 78 162 79 161C80 160 93 155 94 155C95 155 93 162 89 173L85 184L79 186C73 188 72 188 72 188ZM157 140C157 130 157 121 156 119C156 116 156 115 159 115C160 114 166 112 171 109C176 107 181 105 181 106C182 106 181 111 179 116C178 122 176 132 175 138C174 145 173 151 173 151C172 151 158 158 158 158C157 158 157 150 157 140ZM178 149C178 146 185 115 186 114C187 113 202 107 204 107C206 107 205 113 199 131L195 146L188 148C184 149 180 150 179 150C179 150 178 150 178 149ZM285 103C285 95 285 84 285 78C285 67 285 67 288 66C293 65 300 63 308 59C320 54 319 54 315 69C311 81 308 93 306 102C305 108 305 109 302 109C301 110 296 112 292 114C288 115 285 117 285 117C284 117 284 111 285 103ZM311 106C311 105 313 97 316 87C318 77 320 68 321 67C321 66 322 65 323 64C325 63 345 56 346 56C348 56 347 62 341 78C332 104 334 102 323 105C318 106 313 107 312 108C312 108 311 107 311 106ZM443 74C442 73 442 15 442 14C443 14 445 13 447 13C450 13 458 10 466 6C474 3 481 0 481 1C482 1 480 10 478 20C475 30 472 45 470 52C469 60 467 66 467 66C466 66 461 68 455 71C442 76 443 75 443 74ZM475 64C475 64 478 52 481 37L487 11L503 5C512 2 519 0 519 1C521 2 505 55 502 59C502 59 497 61 490 62C484 63 478 64 477 65C476 65 475 65 475 64Z'],
  kachi: [520, 295, 'M28 292C28 290 53 225 68 186C72 175 75 167 75 167C73 167 30 186 15 193C8 196 2 199 1 199C1 198 25 138 26 137C26 136 41 132 59 127C76 122 91 118 92 118C92 117 97 103 102 85C108 68 113 53 114 53C114 52 118 51 122 51C126 50 138 48 147 46C157 45 166 43 166 44C168 45 167 49 156 74C149 89 144 101 144 102C144 103 171 94 195 86C218 78 216 78 220 84C221 87 224 92 227 96L231 102L221 122C208 150 203 160 188 196C163 260 160 265 148 265C143 265 139 262 125 247C114 235 111 231 102 228C97 226 97 226 111 223C117 223 125 221 130 220L139 218L141 213C143 208 168 136 168 135C167 135 157 138 145 142L124 149L108 180C90 219 84 232 82 236C80 241 79 243 73 246C70 248 60 259 49 270C26 295 28 294 28 292ZM258 263C258 261 271 217 281 187C287 168 292 152 292 151C291 151 235 175 220 183C214 186 210 188 209 188C209 187 217 151 219 145C220 142 221 142 262 126C285 117 304 110 304 110C304 109 310 81 310 80C309 80 289 89 263 101C252 106 244 110 243 110C243 109 245 106 247 102C252 92 252 92 245 92C242 92 239 92 239 92C240 88 378 1 383 1C384 1 383 3 382 5C379 10 379 11 384 15C387 17 387 18 387 20C386 25 388 28 395 35L402 42L399 43C396 44 358 60 357 60C357 61 347 94 347 95C347 96 359 92 373 87C403 77 428 69 429 69C429 69 425 75 419 82C413 89 406 98 403 101C398 109 401 108 362 124C348 129 336 134 336 134C336 135 333 141 330 150C307 205 308 203 301 210C297 214 292 221 288 226C273 245 258 264 258 263ZM427 204C427 199 485 90 490 84C491 84 494 84 500 85C505 86 512 87 514 87C517 88 519 89 520 90C520 90 510 105 497 124L475 156L451 180C438 194 427 204 427 204ZM406 136C407 124 408 114 408 113C409 112 433 98 435 98C436 98 437 96 432 121L427 143L417 150C412 155 407 158 406 158C406 158 406 148 406 136ZM439 135C440 124 445 90 445 89C447 88 469 80 470 81C470 81 468 91 465 103L460 124L450 134C445 139 440 143 440 143C439 143 439 140 439 135Z'],
  pon: [520, 297, 'M323 296C302 290 292 271 300 254C305 244 313 239 330 234C383 222 420 197 456 149C473 126 477 123 490 123C502 123 515 131 518 142C527 165 495 216 452 248C410 280 348 303 323 296ZM154 295C141 292 137 288 134 273C132 265 125 222 120 190C116 160 116 163 113 164C112 164 99 168 85 172C41 186 32 187 19 183C4 179-3 162 2 147C10 127 29 118 84 107C96 104 107 102 107 101C107 101 106 98 105 94C99 74 97 61 101 53C107 40 128 29 147 29C169 29 177 40 177 73C177 83 177 88 178 88C179 88 185 86 193 84L207 81L204 76C191 56 197 29 217 14C242-4 271-4 289 15C314 42 302 84 266 96L260 98L260 105C259 125 245 133 191 145C180 148 180 147 182 159C186 175 192 223 194 242C197 276 193 286 175 293C169 295 157 296 154 295ZM42 292C26 286 21 269 27 246C35 221 50 196 62 189C69 185 86 185 93 189C109 197 110 213 97 249C85 281 74 292 55 293C48 293 44 293 42 292ZM240 251C227 246 218 234 203 204C192 183 192 175 203 165C220 149 242 154 266 178C284 196 288 209 282 227C276 243 253 256 240 251ZM366 172C350 167 309 151 303 147C289 136 289 116 303 100C316 85 333 83 360 94C389 106 404 122 404 138C404 160 386 177 366 172ZM256 63C268 57 270 40 258 34C244 26 226 43 234 56C238 64 248 67 256 63Z'],
  shu: [520, 266, 'M8 258C11 255 14 252 14 251C14 251 15 250 16 249C17 248 19 244 19 242C19 242 20 241 20 240C22 237 22 236 19 238C16 239 16 238 21 234C25 231 26 229 26 227C26 226 27 225 27 224C28 223 29 222 28 222C28 221 60 197 61 198C62 198 86 181 120 157C144 140 146 138 171 118C216 81 246 58 270 42C277 37 277 37 256 58C235 78 217 98 182 138C139 187 131 194 76 230C56 242 57 242 63 236C66 233 68 230 68 230C67 230 67 230 51 240C45 244 38 249 36 250L32 252L36 247L42 242L37 245C35 246 31 249 28 250C24 253 22 254 24 252C24 251 24 251 23 252C22 252 17 255 12 258L2 264L8 258ZM24 221C28 216 42 207 40 209C38 212 30 218 24 221L20 223L24 221ZM192 189C192 188 194 187 197 185C202 182 203 180 200 181C199 182 202 179 206 175C210 171 213 168 212 168C211 168 211 168 212 166C216 161 216 160 213 161C211 162 209 162 209 162C209 161 217 156 218 156C218 156 220 155 222 153C227 149 250 140 277 132C287 129 290 128 291 127C291 125 294 118 298 109C301 101 304 94 304 93C304 93 291 99 276 106C261 113 247 119 244 120L240 122L242 120C243 118 244 117 244 116C244 116 245 115 246 114C246 113 247 112 247 111C246 111 247 109 247 108C249 106 248 103 246 103C245 104 246 102 248 100C253 94 253 94 249 94C247 95 245 95 245 95C245 94 257 88 258 88C258 89 262 87 266 86C282 78 340 57 341 58C341 59 340 60 338 62C335 67 336 67 344 64C347 63 349 62 350 62C350 62 346 68 342 74C333 88 313 122 314 123C314 123 325 121 336 118C361 111 367 110 366 111C366 112 365 112 364 112C363 112 363 112 364 113C365 114 366 115 365 115C365 116 368 116 373 116L380 115L376 117C373 118 360 123 348 127C336 132 323 136 321 138C319 139 300 146 280 154C259 162 233 172 222 177C192 189 192 189 192 189ZM38 158C43 153 46 150 46 150C45 150 46 148 46 146C47 145 47 143 47 143C46 143 46 142 47 141C48 139 48 139 47 139C45 140 45 139 47 137L49 133L44 136L40 138L46 132C54 124 55 120 48 124C43 127 42 127 46 122C53 115 77 103 108 91C123 85 138 79 150 73C156 71 163 68 166 68C168 67 172 66 174 65C180 62 180 63 172 69C164 76 160 80 164 79C165 78 164 79 162 81C161 82 160 84 160 84C159 85 155 89 149 93C138 100 132 105 135 103C145 98 108 124 82 139C63 150 61 151 66 147C71 143 68 144 56 151C50 155 45 158 44 158C43 158 40 159 36 161L30 165L38 158ZM379 158C380 157 386 149 392 141C411 116 432 84 453 48C463 32 471 22 472 22C472 23 475 22 477 20C480 18 482 17 483 17C483 17 487 15 492 13C497 11 501 9 502 9C503 10 513 5 516 3C526-6 468 68 451 84C441 95 413 124 392 146C384 154 378 160 379 158ZM380 93C380 90 380 81 380 73C381 55 384 41 386 45C386 46 388 45 390 43C392 41 393 40 393 41C393 41 394 41 395 40C396 39 398 38 399 37C400 37 403 36 405 34C407 33 409 32 410 32C410 32 412 30 415 28C417 26 419 25 419 25C419 29 398 75 395 78C394 79 392 82 390 84C388 86 386 89 385 90C384 91 383 93 382 95C379 99 379 99 380 93ZM46 88C57 78 59 76 62 73C63 71 66 69 67 68C69 66 69 66 66 68C62 69 61 69 64 67C66 65 67 62 65 63C63 65 64 62 67 58L70 53L67 54C65 54 62 55 61 55C60 56 61 54 65 52C69 50 72 47 74 46C80 40 154 13 159 15C160 15 160 15 160 14C159 13 159 13 160 14C161 14 167 12 174 9C186 5 189 4 184 7C174 14 168 21 172 21C173 21 171 24 167 28C164 32 162 34 164 34C168 32 160 38 147 45C140 49 132 54 128 57C124 59 115 64 107 69C99 73 90 78 86 80C82 82 80 82 81 82C81 81 82 80 82 80C82 80 83 79 84 78C85 76 82 77 73 82C66 86 60 89 60 89C59 89 60 88 64 81C65 79 64 80 58 82C55 85 49 87 47 89L42 91L46 88ZM412 83C412 82 416 59 418 50C420 41 425 30 426 31C426 32 432 28 433 26C434 25 439 23 451 17C453 16 456 14 457 13C461 10 461 10 448 35C434 60 433 61 425 69C421 73 416 78 415 80C413 84 412 85 412 83Z'],
  zuza: [520, 287, 'M3 282C6 279 27 251 63 203C78 183 99 155 109 141C119 128 128 115 129 113C130 111 131 110 131 110C130 108 61 142 35 157C28 161 22 164 22 164C22 163 23 161 25 158C31 146 40 118 40 112C40 111 39 109 38 108C38 107 37 106 37 106C37 105 48 101 67 94C82 89 92 85 155 61C177 53 195 46 195 46C195 46 195 52 193 60C192 67 190 79 189 85L188 97L166 126C153 142 143 155 143 156C143 156 148 159 154 162C172 171 213 194 215 196C215 197 213 199 211 202C203 210 189 236 189 241C189 242 189 243 188 243C188 243 152 217 132 201L119 191L101 207C79 226 53 248 52 248C52 248 52 247 53 247C53 246 54 245 54 245C54 244 52 245 26 266C16 275 6 282 4 283L2 285L3 282ZM287 256C297 230 308 203 314 189C326 161 340 127 340 126C339 126 307 137 306 138C306 138 303 147 299 158L293 176L285 183C281 187 274 193 271 197C268 201 266 204 265 204C265 204 270 173 273 154C273 151 273 148 273 148C270 148 223 167 211 173C203 177 202 177 205 171C207 167 217 136 217 134C217 133 216 131 216 130C214 128 214 128 247 119C265 114 280 110 280 110C280 109 281 102 283 93C290 64 289 66 295 63C303 59 336 45 336 45C337 45 334 52 330 61C322 81 316 99 316 100C317 100 325 98 334 95L351 90L356 77C363 57 368 44 370 42C372 39 412 20 413 21C413 22 411 28 408 35C400 52 391 78 391 79C391 80 395 80 407 77C416 75 428 72 434 71L445 68L443 71C417 103 415 105 410 106C407 107 399 109 393 111L381 114L372 136C354 181 351 186 344 194C340 197 333 205 328 212C323 218 311 231 302 242C293 252 286 261 285 261C285 261 286 259 287 256ZM424 202C426 200 436 184 447 166C459 147 472 126 477 119L486 105L493 103C502 100 517 97 518 97C519 97 516 102 512 107C508 112 498 126 489 138C474 159 473 160 458 173C450 180 439 190 435 194C431 197 426 201 425 203L423 204L424 202ZM411 154C411 146 412 136 412 131L412 123L426 115C442 107 443 107 442 110C438 130 431 152 428 153C427 155 422 158 418 162L410 168L411 154ZM442 145C449 108 449 108 454 104C459 101 478 91 479 91C479 91 468 117 462 132C461 134 457 137 452 141C441 149 442 149 442 145ZM193 104C193 103 195 89 198 74C204 36 204 33 207 31C211 28 241 11 242 11C243 11 242 14 240 19C239 23 234 37 229 49C223 68 221 72 218 76C208 88 196 102 194 104L192 106L193 104ZM223 87C223 85 243 31 246 24C247 21 250 19 256 15C270 7 282 1 282 2C281 3 278 11 274 20C270 29 264 42 261 50L256 62L248 68C244 71 237 76 232 81C227 85 223 88 223 87ZM408 70C408 66 425 22 429 18C431 15 457 1 458 2C458 3 453 13 446 26C435 48 434 50 429 54C426 56 420 61 416 65C411 68 408 71 408 70ZM437 63C444 43 455 20 458 18C462 14 488 0 489 1C489 2 470 37 465 44C464 45 458 50 451 54C436 66 436 66 437 63Z'],
};

const _wordPaths = {};
const _kanjiCache = new Map();
const MAX_KANJI_CACHE = 40;

function _getWord(wordKey) {
  const k = String(wordKey || '').toLowerCase();
  if (!WORDS[k]) return null;
  if (!_wordPaths[k]) {
    const [w, h, d] = WORDS[k];
    _wordPaths[k] = { w, h, p: typeof Path2D !== 'undefined' ? new Path2D(d) : null };
  }
  return _wordPaths[k];
}

function _bakeKanji(wordKey, fill, fillEnd, outline, outerOutline, halftone) {
  const s = _getWord(wordKey);
  if (!s || !s.p || typeof document === 'undefined') return null;
  const cacheKey = `${wordKey}|${fill}|${fillEnd || ''}|${outline || ''}|${outerOutline || ''}|${halftone ? 1 : 0}`;
  const existing = _kanjiCache.get(cacheKey);
  if (existing) return existing;

  const pad = 40;
  const edge = s.w * 0.036;
  const c = document.createElement('canvas');
  c.width = s.w + pad * 2;
  c.height = s.h + pad * 2;
  const ctx = c.getContext('2d');
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1. Offset chunky comic drop-shadow for punchy manga separation
  if (outerOutline || outline) {
    ctx.save();
    ctx.translate(pad + 9, pad + 11);
    const shCol = outerOutline || INK;
    ctx.strokeStyle = shCol;
    ctx.fillStyle = shCol;
    ctx.globalAlpha = 0.88;
    ctx.lineWidth = edge * (outerOutline ? 2.5 : 1.9);
    ctx.stroke(s.p);
    ctx.fill(s.p);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(pad, pad);

  // 2. Outer dark anime ink contour
  if (outerOutline) {
    ctx.strokeStyle = outerOutline;
    ctx.fillStyle = outerOutline;
    ctx.lineWidth = edge * 2.85;
    ctx.stroke(s.p);
    ctx.fill(s.p);
  }

  // 3. Inner bright sticker halo border
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.fillStyle = outline;
    ctx.lineWidth = outerOutline ? edge * 1.45 : edge * 2.1;
    ctx.stroke(s.p);
    ctx.fill(s.p);
  }

  // 4. Letter interior: gradient / solid / manga Ben-Day halftone screentone
  ctx.save();
  ctx.clip(s.p);

  const useClassicDotted = halftone && !fillEnd && fill === INK;
  if (useClassicDotted) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-10, -10, s.w + 20, s.h + 20);
  } else if (fillEnd) {
    const grad = ctx.createLinearGradient(0, 0, s.w * 0.12, s.h);
    grad.addColorStop(0, fill);
    grad.addColorStop(1, fillEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(-10, -10, s.w + 20, s.h + 20);
  } else {
    ctx.fillStyle = fill;
    ctx.fillRect(-10, -10, s.w + 20, s.h + 20);
  }

  if (halftone) {
    const tile = document.createElement('canvas');
    tile.width = 20;
    tile.height = 38;
    const tg = tile.getContext('2d');
    tg.fillStyle = useClassicDotted ? (outerOutline || INK) : 'rgba(29, 26, 74, 0.28)';
    const dotR = useClassicDotted ? 4.8 : 4.2;
    tg.beginPath();
    for (const [px, py] of [[0, 0], [20, 0], [0, 38], [20, 38], [10, 19]]) {
      tg.moveTo(px + dotR, py);
      tg.arc(px, py, dotR, 0, TAU);
    }
    tg.fill();
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      if (useClassicDotted) {
        ctx.fillRect(-10, -10, s.w + 20, s.h + 20);
      } else {
        // Manga halftone shading across lower 65% of colored lettering
        ctx.fillRect(-10, s.h * 0.34, s.w + 20, s.h * 0.72);
      }
    }
  } else {
    // Crisp cel-shaded upper highlight gloss band inside lettering
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.lineTo(s.w + 10, -10);
    ctx.lineTo(s.w + 10, s.h * 0.26);
    ctx.quadraticCurveTo(s.w * 0.5, s.h * 0.38, -10, s.h * 0.2);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();

  if (_kanjiCache.size >= MAX_KANJI_CACHE) {
    const oldest = _kanjiCache.keys().next().value;
    _kanjiCache.delete(oldest);
  }
  const entry = { canvas: c, w: s.w, h: s.h, pad };
  _kanjiCache.set(cacheKey, entry);
  return entry;
}

// ═══════════════════════════════════════════════════════════════════════════
//  3. PURE STATELESS ANIME DRAWING PRIMITIVES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Two-tone anime cel-shaded vector shape with thick indigo ink outline and optional rim light.
 */
export function drawInkShape(g, path, opts = {}) {
  if (!path) return;
  const {
    fill = '#ffffff',
    shade = '#c2bdff',
    outline = INK,
    lw = 2.4,
    lightX = -0.6,
    lightY = -0.8,
    offset = 3.5,
    rim = null,
  } = opts;

  const translucent = _isTranslucentColor(fill) || _isTranslucentColor(shade);

  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // For opaque cel shapes, stroke 2x width BEFORE clip so the inner half is masked cleanly,
  // preserving crisp full-width exterior lineart even on delicate small shapes.
  if (outline && lw > 0 && !translucent) {
    g.lineWidth = lw * 2;
    g.strokeStyle = outline;
    g.stroke(path);
  }

  g.save();
  g.clip(path);

  // Base shadow tone
  g.fillStyle = shade;
  g.fill(path);

  // Lit cel tone shifted toward light vector (exposing crisp crescent shadow on far edge)
  g.save();
  g.translate(lightX * offset, lightY * offset);
  g.fillStyle = fill;
  g.fill(path);
  g.restore();

  // Optional sharp anime rim light hugging only the lit interior contour
  if (rim) {
    const len = Math.hypot(lightX, lightY) || 1;
    const nx = lightX / len;
    const ny = lightY / len;
    const rimW = Math.max(1.4, lw * 0.9);
    const shift = rimW * 0.54;
    g.save();
    g.translate(-nx * shift, -ny * shift);
    g.strokeStyle = rim;
    g.lineWidth = rimW;
    g.stroke(path);
    g.restore();
  }

  g.restore();

  // For translucent shapes, stroke after fill so the exterior line doesn't bleed inside
  if (outline && lw > 0 && translucent) {
    g.lineWidth = lw;
    g.strokeStyle = outline;
    g.stroke(path);
  }

  g.restore();
}

/**
 * Organic multi-lobe anime cloud / smoke puff with internal cumulus curve lines and crescent shadow.
 */
export function drawCelCloud(g, x, y, radius, opts = {}) {
  if (!(radius > 0.8)) return;
  const {
    fill = '#ffffff',
    shade = '#c9c5ff',
    rim = '#ffffff',
    outline = INK,
    lw = 2,
    lobes = 5,
    seed = 1,
    alpha = 1,
  } = opts;
  if (alpha <= 0.01) return;

  const count = Math.max(3, Math.min(10, Math.round(lobes)));
  const circles = [];
  // Central billowing crown
  circles.push([x, y - radius * 0.06, radius * 0.72]);
  for (let i = 0; i < count; i++) {
    const h0 = hash2(seed * 13.7 + i, 1.3);
    const h1 = hash2(seed * 7.1 + i, 4.9);
    const h2 = hash2(seed * 3.3 + i, 9.2);
    const ang = (i / count) * TAU - Math.PI * 0.5 + (h0 - 0.5) * 0.52;
    const dist = radius * (0.42 + h1 * 0.34);
    const rr = radius * (0.42 + h2 * 0.32);
    // Slight cumulus flattening on bottom, puffier on top
    const squashY = Math.sin(ang) > 0 ? 0.74 : 0.95;
    circles.push([x + Math.cos(ang) * dist, y + Math.sin(ang) * dist * squashY, rr]);
  }

  const union = new Path2D();
  for (const [cx, cy, rr] of circles) {
    if (rr > 0.4) {
      union.moveTo(cx + rr, cy);
      union.arc(cx, cy, rr, 0, TAU);
    }
  }

  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  g.save();
  g.globalAlpha = baseAlpha;
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Exterior bold ink silhouette
  if (outline && lw > 0) {
    g.lineWidth = lw * 2;
    g.strokeStyle = outline;
    g.stroke(union);
  }

  // Interior cel-shading clipped strictly to union silhouette
  g.save();
  g.clip(union);

  g.fillStyle = shade;
  g.fill(union);

  // Shifted lit cumulus mass
  g.save();
  g.translate(-radius * 0.14, -radius * 0.24);
  g.fillStyle = fill;
  g.fill(union);
  g.restore();

  // Soft bright rim arcs along upper lit crests
  if (rim && radius > 7) {
    g.strokeStyle = rim;
    g.lineWidth = Math.max(1.2, lw * 0.95);
    g.globalAlpha = baseAlpha * 0.85;
    g.beginPath();
    for (let i = 0; i < circles.length; i++) {
      const [cx, cy, rr] = circles[i];
      if (rr > 5 && cy <= y + radius * 0.12) {
        const ir = rr * 0.84;
        g.moveTo(cx + Math.cos(-2.45) * ir, cy + Math.sin(-2.45) * ir);
        g.arc(cx, cy, ir, -2.45, -1.15);
      }
    }
    g.stroke();
  }

  // Signature Sakuga internal cumulus ink curve lines
  if (outline && radius > 8) {
    g.strokeStyle = outline;
    g.lineWidth = Math.max(0.9, lw * 0.65);
    g.globalAlpha = baseAlpha * 0.75;
    g.beginPath();
    for (let i = 1; i < circles.length; i++) {
      const [cx, cy, rr] = circles[i];
      if (rr > 4.5 && hash2(seed + i * 2.1, 17.3) > 0.25) {
        const a0 = -2.65 + hash2(seed, i * 5.7) * 0.35;
        const a1 = a0 + 1.05 + hash2(i, seed * 3.1) * 0.65;
        g.moveTo(cx + Math.cos(a0) * rr, cy + Math.sin(a0) * rr);
        g.arc(cx, cy, rr, a0, a1);
      }
    }
    g.stroke();
  }

  g.restore();
  g.restore();
}

/**
 * Dramatic Sakuga rising water crown with curved curling crests, bright foam tips,
 * translucent layered core, base foam collar, and crisp anime ink outline.
 */
export function drawAnimeSplashCrown(g, x, y, progress, opts = {}) {
  const k = clamp(progress, 0, 1);
  if (k <= 0.005 || k >= 0.998) return;

  const {
    width = 64,
    height = 48,
    fill = '#e6fbff',
    mid = '#7be6ff',
    shade = '#2b9cd8',
    outline = INK,
    seed = 1,
  } = opts;

  const surge = Math.sin(clamp(k / 0.88, 0, 1) * Math.PI);
  const spread = 0.56 + easeOutCubic(k) * 0.74;
  const fade = k > 0.72 ? 1 - easeInCubic((k - 0.72) / 0.28) : 1;
  if (fade <= 0.01) return;

  const curW = width * spread;
  const tongueCount = 7;

  const buildCrown = (layerOffset, hScale, wScale, phaseDelay) => {
    const p = new Path2D();
    const tips = [];
    const halfBase = curW * 0.58 * wScale;
    p.moveTo(x - halfBase, y + 2);

    for (let i = 0; i < tongueCount; i++) {
      const u = i / (tongueCount - 1) - 0.5; // -0.5 .. +0.5
      const h0 = hash2(seed * 11.3 + i, 2.7 + layerOffset);
      const h1 = hash2(seed * 5.9 + i, 8.1 + layerOffset);
      const h2 = hash2(seed * 17.1 + i, 3.4 + layerOffset);

      const delay = h0 * 0.14 + phaseDelay;
      const lk = clamp((k - delay) / (1 - delay), 0, 1);
      const rise = Math.sin(lk * Math.PI) * (1 - lk * 0.18);
      // Taller central & flaring side plumes with authentic crown dip
      const crownProfile = 0.65 + (1 - Math.abs(u) * 1.15) * 0.52 + (i % 2 === 0 ? 0.14 : -0.05);
      const up = height * hScale * rise * crownProfile * (0.72 + h1 * 0.52);

      const segW = (curW * wScale) / tongueCount;
      const bx = x + u * curW * wScale;
      const lean = (u * 2.15 + (h2 - 0.5) * 0.55) * (0.42 + lk * 0.38);
      const tx = bx + lean * up * 0.62;
      const ty = y - up;

      // Concave swooping anime water tongue curving outward into a sharp curling crest
      const c1x = bx - segW * 0.54 + lean * up * 0.12;
      const c1y = y - up * 0.28;
      const c2x = tx - Math.sign(u || (h2 - 0.5)) * segW * 0.18;
      const c2y = ty + up * 0.18;
      const r1x = bx + segW * 0.42 + lean * up * 0.14;
      const r1y = y - up * 0.32;

      if (i === 0) {
        p.quadraticCurveTo(c1x, c1y, tx, ty);
      } else {
        p.bezierCurveTo(c1x, c1y, c2x, c2y, tx, ty);
      }
      p.quadraticCurveTo(r1x, r1y, bx + segW * 0.68, y - Math.max(0, up * 0.08));

      tips.push({ tx, ty, up, u, lean, lk });
    }

    p.lineTo(x + halfBase, y + 2);
    p.quadraticCurveTo(x, y + 6 * surge, x - halfBase, y + 2);
    p.closePath();
    return { path: p, tips };
  };

  const baseAlpha = g.globalAlpha * fade;
  g.save();
  g.globalAlpha = baseAlpha;
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // 1. Back shadow crown for 3D cylindrical volume
  const back = buildCrown(3.7, 0.78, 1.08, 0.04);
  if (outline) {
    g.strokeStyle = outline;
    g.lineWidth = 3.2;
    g.stroke(back.path);
  }
  g.fillStyle = shade;
  g.fill(back.path);

  // 2. Main luminous foreground crown
  const front = buildCrown(0, 1.0, 0.96, 0);
  if (outline) {
    g.strokeStyle = outline;
    g.lineWidth = 4.4;
    g.stroke(front.path);
  }

  g.save();
  g.clip(front.path);

  // Multi-stop translucent-feel anime water body gradient
  const grad = g.createLinearGradient(x, y - height * 1.15, x, y + 4);
  grad.addColorStop(0, fill);
  grad.addColorStop(0.36, mid);
  grad.addColorStop(0.84, shade);
  grad.addColorStop(1, shade);
  g.fillStyle = grad;
  g.fill(front.path);

  // Inner cel highlight streaks sweeping up each plume
  g.fillStyle = fill;
  for (const tip of front.tips) {
    if (tip.up < 5) continue;
    // Frothy white anime foam crest cap
    g.beginPath();
    g.ellipse(
      tip.tx - tip.lean * 2.2,
      tip.ty + tip.up * 0.16,
      Math.max(2.2, tip.up * 0.17 + 1.6),
      Math.max(3, tip.up * 0.34),
      tip.lean * 0.35,
      0,
      TAU
    );
    g.fill();

    // Crisp curving highlight ribbon along the inner water wall
    g.strokeStyle = '#ffffff';
    g.lineWidth = Math.max(1.2, tip.up * 0.055);
    g.globalAlpha = 0.78 * baseAlpha;
    g.beginPath();
    g.moveTo(tip.tx - tip.lean * tip.up * 0.25, y - tip.up * 0.15);
    g.quadraticCurveTo(
      tip.tx - tip.lean * tip.up * 0.12,
      tip.ty + tip.up * 0.42,
      tip.tx,
      tip.ty + tip.up * 0.12
    );
    g.stroke();
    g.globalAlpha = baseAlpha;
  }

  g.restore();

  // 3. Detached foam beads breaking off the tallest crests mid-splash
  if (k > 0.18) {
    const detach = clamp((k - 0.18) / 0.82, 0, 1);
    for (let i = 0; i < front.tips.length; i++) {
      const tip = front.tips[i];
      if (tip.up < 10) continue;
      const bx = tip.tx + tip.lean * (8 + detach * 22);
      const by = tip.ty - (4 + detach * 14) + detach * detach * 26;
      const br = Math.max(0.8, (2.2 + hash2(seed + i, 21.1) * 2.8) * (1 - detach * 0.75));
      g.fillStyle = fill;
      g.strokeStyle = outline;
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(bx, by, br, 0, TAU);
      g.fill();
      if (outline) g.stroke();
    }
  }

  // 4. Bubbly waterline foam collar anchoring crown into water surface
  const collarW = curW * 0.62;
  const collarH = Math.max(3.5, 8.5 * surge);
  g.beginPath();
  g.ellipse(x, y + 1.5, collarW, collarH, 0, 0, TAU);
  g.fillStyle = '#ffffff';
  g.globalAlpha = 0.82 * baseAlpha;
  g.fill();
  if (outline) {
    g.strokeStyle = outline;
    g.lineWidth = 1.6;
    g.globalAlpha = 0.55 * baseAlpha;
    g.beginPath();
    g.ellipse(x, y + 1.8, collarW * 1.03, collarH * 1.08, 0, 0.15, Math.PI - 0.15);
    g.stroke();
  }

  g.restore();
}

/**
 * Foreshortened elliptical anime water ripple with broken specular arcs & accent water-depth shadow.
 */
export function drawAnimeRipple(g, x, y, rx, ry, progress, opts = {}) {
  const k = clamp(progress, 0, 1);
  if (k >= 0.998 || rx <= 0.5 || ry <= 0.2) return;

  const {
    color = '#ffffff',
    accent = '#7be6ff',
    lw = 2.6,
    doubleRing = true,
  } = opts;

  const exp = 0.24 + easeOutCubic(k) * 0.86;
  const alpha = (1 - easeInCubic(clamp((k - 0.28) / 0.72, 0, 1))) * clamp(k * 9, 0, 1);
  if (alpha <= 0.01) return;

  const curRx = rx * exp;
  const curRy = ry * exp;
  const strokeW = Math.max(0.6, lw * (1 - k * 0.68));

  // Broken specular arc segments [startAngle, endAngle, widthMul]
  const arcs = [
    [0.14, 1.38, 1.18],   // prominent front-right bright lip
    [1.68, 2.74, 1.05],   // front-left specular curve
    [3.12, 3.92, 0.72],   // far-left delicate sliver
    [4.42, 5.78, 0.82],   // back-right rim glint
  ];

  const baseAlpha = g.globalAlpha * alpha;
  g.save();
  g.lineCap = 'round';

  const drawBrokenRing = (rX, rY, w, col, acc, aMul, phaseOff) => {
    // 1. Soft colored underwater shadow/accent reflection slightly beneath the bright crest
    g.strokeStyle = acc;
    g.globalAlpha = baseAlpha * aMul * 0.62;
    for (const [a0, a1, wm] of arcs) {
      g.lineWidth = w * wm * 1.35;
      g.beginPath();
      g.ellipse(x, y + 1.6, rX * 1.01, rY * 1.04, 0, a0 + phaseOff, a1 + phaseOff);
      g.stroke();
    }

    // 2. Crisp bright anime specular surface highlight arcs
    g.strokeStyle = col;
    g.globalAlpha = baseAlpha * aMul;
    for (const [a0, a1, wm] of arcs) {
      g.lineWidth = w * wm;
      g.beginPath();
      g.ellipse(x, y, rX, rY, 0, a0 + phaseOff, a1 + phaseOff);
      g.stroke();
    }

    // 3. Pinpoint diamond shimmer accent on front-left wave peak
    if (alpha * aMul > 0.28) {
      const gx = x + Math.cos(1.1 + phaseOff) * rX;
      const gy = y + Math.sin(1.1 + phaseOff) * rY;
      g.fillStyle = col;
      g.globalAlpha = baseAlpha * aMul * 0.9;
      g.beginPath();
      g.ellipse(gx, gy, w * 1.8, w * 0.65, 0, 0, TAU);
      g.fill();
    }
  };

  drawBrokenRing(curRx, curRy, strokeW, color, accent, 0.95, 0);

  if (doubleRing) {
    const innerScale = 0.62 + k * 0.08;
    drawBrokenRing(curRx * innerScale, curRy * innerScale, strokeW * 0.72, accent, color, 0.72, 0.85);
  }

  g.restore();
}

/**
 * Tapered high-speed anime crescent slash smear whose leading edge races ahead
 * and tail snaps shut, layered with additive bloom, notched smear silhouette, hot core,
 * crisp ink outline, trailing ink wisps, and leading flash glint.
 */
export function drawAnimeSlash(g, x, y, opts = {}) {
  const {
    radius = 90,
    angle = -0.4,
    sweep = 1.6,
    thickness = 22,
    progress = 0.5,
    coreColor = '#ffffff',
    midColor = '#ff5fa8',
    edgeColor = '#5a4fd8',
    inkColor = INK,
  } = opts;

  const k = clamp(progress, 0, 1);
  const head = easeOutCubic(clamp(k / 0.42, 0, 1));
  const tail = easeInCubic(clamp((k - 0.16) / 0.84, 0, 1));
  if (head - tail < 0.014 || radius <= 2) return;

  // Place arc center perpendicular to `angle` so the slash apex cuts directly through (x, y)
  const cx = x + Math.cos(angle + Math.PI * 0.5) * radius;
  const cy = y + Math.sin(angle + Math.PI * 0.5) * radius;
  const apexAng = angle - Math.PI * 0.5;
  const aStart = apexAng - sweep * 0.5;
  const fade = k > 0.78 ? 1 - (k - 0.78) / 0.22 : 1;

  const buildCrescent = (thick, radOffset = 0, withNotches = false) => {
    const p = new Path2D();
    const N = 28;
    const R = radius + radOffset;
    for (let i = 0; i <= N; i++) {
      const q = i / N;
      const u = lerp(tail, head, q);
      const a = aStart + sweep * u;
      const px = cx + Math.cos(a) * R;
      const py = cy + Math.sin(a) * R;
      if (i === 0) p.moveTo(px, py);
      else p.lineTo(px, py);
    }
    for (let i = N; i >= 0; i--) {
      const q = i / N;
      const u = lerp(tail, head, q);
      const a = aStart + sweep * u;
      // Skewed Sakuga taper: needle-sharp leading tip, thickest near 65%, whipping tail
      let profile = Math.pow(Math.sin(q * Math.PI), 0.62) * (0.48 + 0.72 * q);
      if (withNotches && q > 0.14 && q < 0.82) {
        // Subtle Trigger-style jagged energy smear cutouts along inner trailing edge
        const notch = Math.sin(q * Math.PI * 7) * 0.16;
        profile = Math.max(0.06, profile + notch);
      }
      const rr = Math.max(2, R - thick * profile);
      p.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    p.closePath();
    return p;
  };

  const baseAlpha = g.globalAlpha * fade;
  g.save();
  g.globalAlpha = baseAlpha;
  g.lineJoin = 'round';
  g.lineCap = 'round';

  const outerPath = buildCrescent(thickness * 1.18, 2, true);
  const midPath = buildCrescent(thickness * 0.82, 0.5, false);
  const corePath = buildCrescent(thickness * 0.4, -0.5, false);

  // 1. Additive atmospheric outer energy glow
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.34 * baseAlpha;
  g.fillStyle = edgeColor;
  g.fill(buildCrescent(thickness * 1.55, 5, false));
  g.restore();

  // 2. Bold outer cel blade gradient (edgeColor -> midColor)
  const tailAng = aStart + sweep * tail;
  const headAng = aStart + sweep * head;
  const grad = g.createLinearGradient(
    cx + Math.cos(tailAng) * radius,
    cy + Math.sin(tailAng) * radius,
    cx + Math.cos(headAng) * radius,
    cy + Math.sin(headAng) * radius
  );
  grad.addColorStop(0, edgeColor);
  grad.addColorStop(0.55, midColor);
  grad.addColorStop(1, coreColor);

  g.fillStyle = edgeColor;
  g.fill(outerPath);
  g.fillStyle = grad;
  g.fill(midPath);

  // 3. Hot white incandescent slash core
  g.fillStyle = coreColor;
  g.fill(corePath);

  // 4. Crisp anime ink edge contour
  if (inkColor) {
    g.strokeStyle = inkColor;
    g.lineWidth = Math.max(1.2, thickness * 0.085);
    g.stroke(outerPath);
  }

  // 5. Trailing razor-thin ink & accent speed wisps sweeping outside/inside the slash
  const wispTail = Math.max(0, tail - 0.14);
  const wispHead = Math.min(1, head + 0.04);
  if (wispHead - wispTail > 0.05) {
    for (const [rOff, col, w, shift] of [
      [thickness * 0.52, inkColor || edgeColor, 1.9, -0.06],
      [-thickness * 0.92, midColor, 2.2, -0.09],
      [thickness * 0.88, coreColor, 1.3, 0.02],
    ]) {
      const a0 = aStart + sweep * clamp(wispTail + shift, 0, 1);
      const a1 = aStart + sweep * clamp(wispHead + shift, 0, 1);
      if (a1 - a0 > 0.04) {
        g.strokeStyle = col;
        g.lineWidth = w * (1 - k * 0.45);
        g.globalAlpha = 0.72 * baseAlpha;
        g.beginPath();
        g.arc(cx, cy, Math.max(4, radius + rOff), a0, a1);
        g.stroke();
      }
    }
  }

  // 6. Blinding flash star right at the racing leading tip
  if (k < 0.56) {
    const tipFlash = Math.sin(clamp(k / 0.56, 0, 1) * Math.PI);
    const tx = cx + Math.cos(headAng) * radius;
    const ty = cy + Math.sin(headAng) * radius;
    const sr = thickness * 0.95 * tipFlash;
    g.save();
    g.translate(tx, ty);
    g.rotate(headAng);
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = coreColor;
    g.globalAlpha = 0.92 * tipFlash * baseAlpha;
    g.beginPath();
    g.moveTo(0, -sr * 1.4);
    g.quadraticCurveTo(sr * 0.14, -sr * 0.14, sr * 0.85, 0);
    g.quadraticCurveTo(sr * 0.14, sr * 0.14, 0, sr * 1.4);
    g.quadraticCurveTo(-sr * 0.14, sr * 0.14, -sr * 0.85, 0);
    g.quadraticCurveTo(-sr * 0.14, -sr * 0.14, 0, -sr * 1.4);
    g.closePath();
    g.fill();
    g.restore();
  }

  g.restore();
}

/**
 * Genuine recursive midpoint-displaced anime lightning bolt with layered additive outer glow,
 * saturated electric corona, crisp white core, and secondary forked tendrils.
 */
export function drawFractalLightning(g, x0, y0, x1, y1, opts = {}) {
  const {
    seed = 1,
    depth = 3,
    jagged = 0.24,
    branches = 2,
    coreColor = '#ffffff',
    glowColor = '#42f5ff',
    width = 3.5,
    alpha = 1,
  } = opts;

  if (alpha <= 0.01 || width <= 0.1) return;
  const dist = Math.hypot(x1 - x0, y1 - y0);
  if (dist < 1) return;

  const maxDepth = clamp(Math.round(depth), 1, 5);
  let hCounter = 1;

  // Build midpoint-displaced polyline deterministically
  const subdivide = (ax, ay, bx, by, lvl, jagAmp) => {
    const pts = [[ax, ay], [bx, by]];
    let curAmp = jagAmp;
    for (let d = 0; d < lvl; d++) {
      const next = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const [px0, py0] = pts[i];
        const [px1, py1] = pts[i + 1];
        const dx = px1 - px0;
        const dy = py1 - py0;
        const segLen = Math.hypot(dx, dy) || 1;
        const nx = -dy / segLen;
        const ny = dx / segLen;
        const rPerp = (hash2(seed * 19.3 + hCounter, d * 7.1 + i * 3.7) - 0.5) * 2;
        const rAlong = (hash2(seed * 5.7 + i, hCounter * 11.1 + d) - 0.5) * 0.22;
        hCounter += 1;
        const mx = (px0 + px1) * 0.5 + dx * rAlong + nx * segLen * curAmp * rPerp;
        const my = (py0 + py1) * 0.5 + dy * rAlong + ny * segLen * curAmp * rPerp;
        next.push([mx, my], [px1, py1]);
      }
      pts.length = 0;
      for (let i = 0; i < next.length; i++) pts.push(next[i]);
      curAmp *= 0.62;
    }
    return pts;
  };

  const mainPts = subdivide(x0, y0, x1, y1, maxDepth, jagged);
  const mainPath = new Path2D();
  mainPath.moveTo(mainPts[0][0], mainPts[0][1]);
  for (let i = 1; i < mainPts.length; i++) mainPath.lineTo(mainPts[i][0], mainPts[i][1]);

  // Forked secondary electric tendrils
  const branchPath = new Path2D();
  const branchCount = clamp(Math.round(branches), 0, 5);
  const baseAng = Math.atan2(y1 - y0, x1 - x0);
  const nMain = mainPts.length;

  for (let b = 0; b < branchCount; b++) {
    if (nMain < 4) break;
    const frac = 0.2 + (b + 0.5) / Math.max(1, branchCount) * 0.56;
    const idx = clamp(Math.floor(frac * (nMain - 1)), 1, nMain - 2);
    const [sx, sy] = mainPts[idx];
    const side = hash2(seed * 9.1 + b, 31.4) > 0.5 ? 1 : -1;
    const bAng = baseAng + side * (0.42 + hash2(seed + b * 4.3, 12.7) * 0.52);
    const bLen = dist * (0.24 + hash2(b * 6.1, seed * 8.3) * 0.26);
    const ex = sx + Math.cos(bAng) * bLen;
    const ey = sy + Math.sin(bAng) * bLen;
    const bPts = subdivide(sx, sy, ex, ey, Math.max(1, maxDepth - 1), jagged * 1.15);
    branchPath.moveTo(bPts[0][0], bPts[0][1]);
    for (let i = 1; i < bPts.length; i++) branchPath.lineTo(bPts[i][0], bPts[i][1]);

    // Tiny micro-fork off middle of branch for authentic anime crackle
    if (bPts.length >= 4 && hash2(seed * 3.1, b + 99) > 0.35) {
      const m = bPts[Math.floor(bPts.length * 0.5)];
      const subAng = bAng - side * (0.45 + hash2(b, seed * 15) * 0.4);
      const subLen = bLen * 0.42;
      const sPts = subdivide(m[0], m[1], m[0] + Math.cos(subAng) * subLen, m[1] + Math.sin(subAng) * subLen, 1, jagged * 1.2);
      branchPath.moveTo(sPts[0][0], sPts[0][1]);
      for (let i = 1; i < sPts.length; i++) branchPath.lineTo(sPts[i][0], sPts[i][1]);
    }
  }

  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  g.save();
  g.lineJoin = 'bevel';
  g.lineCap = 'round';

  // Pass 1: Wide additive outer electric atmosphere
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = glowColor;
  g.globalAlpha = 0.22 * baseAlpha;
  g.lineWidth = width * 5.0;
  g.stroke(mainPath);
  g.lineWidth = width * 2.8;
  g.stroke(branchPath);

  // Pass 2: Saturated electric plasma halo
  g.globalAlpha = 0.58 * baseAlpha;
  g.lineWidth = width * 2.4;
  g.stroke(mainPath);
  g.lineWidth = width * 1.35;
  g.stroke(branchPath);
  g.restore();

  // Pass 3: Crisp anime contrast mid-stroke
  g.strokeStyle = glowColor;
  g.globalAlpha = 0.94 * baseAlpha;
  g.lineWidth = width * 1.35;
  g.stroke(mainPath);
  g.lineWidth = width * 0.78;
  g.stroke(branchPath);

  // Pass 4: Incandescent pure white core
  g.strokeStyle = coreColor;
  g.globalAlpha = baseAlpha;
  g.lineWidth = Math.max(1.1, width * 0.58);
  g.stroke(mainPath);
  g.lineWidth = Math.max(0.7, width * 0.34);
  g.stroke(branchPath);

  // Pass 5: Crisp electric contact node flare at strike endpoint
  if (baseAlpha > 0.12) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    const nodeR = width * 3.8;
    const rg = g.createRadialGradient(x1, y1, 0, x1, y1, nodeR);
    rg.addColorStop(0, coreColor);
    rg.addColorStop(0.38, glowColor);
    rg.addColorStop(1, 'rgba(66,245,255,0)');
    g.globalAlpha = 0.85 * baseAlpha;
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x1, y1, nodeR, 0, TAU);
    g.fill();
    g.restore();
  }

  g.restore();
}

/**
 * Cinematic anime orbital / plasma laser beam with rippling volumetric shaft,
 * outer bloom, helical energy vortex rings, downward speed spears, and flaring impact dome.
 */
export function drawVolumetricBeam(g, x, yTop, yBottom, opts = {}) {
  const {
    width = 56,
    coreColor = '#ffffff',
    midColor = '#40f5ff',
    outerColor = '#ff3377',
    progress = 0.5,
    time = 0,
    rings = 4,
  } = opts;

  const k = clamp(progress, 0, 1);
  if (k <= 0.004 || k >= 0.996 || width <= 1) return;

  const top = Math.min(yTop, yBottom);
  const bot = Math.max(yTop, yBottom);
  const span = Math.max(20, bot - top);

  // Sakuga beam width envelope: explosive overshoot ignition -> crackling burn -> pinch-off
  let env;
  if (k < 0.13) {
    env = easeOutBack(k / 0.13) * 1.06;
  } else if (k < 0.74) {
    env = 1.0 + Math.sin(time * 42) * 0.065 + Math.cos(time * 27) * 0.04;
  } else {
    env = 1 - easeInCubic((k - 0.74) / 0.26);
  }
  const bw = Math.max(1.5, width * env);
  const alpha = k > 0.78 ? 1 - (k - 0.78) / 0.22 : clamp(k * 16, 0, 1);

  const traceWavyColumn = (halfW, amp, freq, phase) => {
    const segs = 16;
    const p = new Path2D();
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const py = top + span * u;
      const flare = 1 + (u > 0.84 ? ((u - 0.84) / 0.16) * 0.34 : 0);
      const w = halfW * flare + Math.sin(u * freq - time * 26 + phase) * amp;
      if (i === 0) p.moveTo(x - w, py);
      else p.lineTo(x - w, py);
    }
    for (let i = segs; i >= 0; i--) {
      const u = i / segs;
      const py = top + span * u;
      const flare = 1 + (u > 0.84 ? ((u - 0.84) / 0.16) * 0.34 : 0);
      const w = halfW * flare + Math.cos(u * freq - time * 24 + phase) * amp;
      p.lineTo(x + w, py);
    }
    p.closePath();
    return p;
  };

  const baseAlpha = g.globalAlpha * alpha;
  g.save();
  g.globalAlpha = baseAlpha;

  // 1. Wide additive outer atmospheric bloom
  g.save();
  g.globalCompositeOperation = 'lighter';
  const bloomW = bw * 2.1;
  const bloomGrad = g.createLinearGradient(x - bloomW, 0, x + bloomW, 0);
  bloomGrad.addColorStop(0, 'rgba(0,0,0,0)');
  bloomGrad.addColorStop(0.24, outerColor);
  bloomGrad.addColorStop(0.5, midColor);
  bloomGrad.addColorStop(0.76, outerColor);
  bloomGrad.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = 0.42 * baseAlpha;
  g.fillStyle = bloomGrad;
  g.fillRect(x - bloomW, top, bloomW * 2, span + bw * 0.25);
  g.restore();

  // 2. Back half of rising/falling vortex shock rings (behind main beam)
  const ringCount = clamp(Math.round(rings), 0, 8);
  const ringData = [];
  for (let i = 0; i < ringCount; i++) {
    const ru = ((i / Math.max(1, ringCount)) + time * 0.85) % 1;
    const ry = bot - ru * span * 0.88;
    const rRx = bw * (0.78 + Math.sin(ru * Math.PI) * 0.58);
    const rRy = rRx * 0.26;
    const rA = Math.sin(ru * Math.PI) * 0.88;
    ringData.push({ ry, rRx, rRy, rA, i });
  }

  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const r of ringData) {
    g.strokeStyle = outerColor;
    g.lineWidth = Math.max(1.5, bw * 0.08);
    g.globalAlpha = r.rA * 0.55 * baseAlpha;
    g.beginPath();
    g.ellipse(x, r.ry, r.rRx, r.rRy, 0, Math.PI, TAU);
    g.stroke();
  }
  g.restore();

  // 3. Undulating outer & mid plasma column
  const outerCol = traceWavyColumn(bw * 0.64, bw * 0.08, 12, 0);
  const midCol = traceWavyColumn(bw * 0.44, bw * 0.055, 16, 1.4);
  const coreCol = traceWavyColumn(bw * 0.24, bw * 0.03, 20, 2.8);

  g.fillStyle = outerColor;
  g.globalAlpha = 0.72 * baseAlpha;
  g.fill(outerCol);

  g.fillStyle = midColor;
  g.globalAlpha = 0.92 * baseAlpha;
  g.fill(midCol);

  // Crisp incandescent white core
  g.fillStyle = coreColor;
  g.globalAlpha = baseAlpha;
  g.fill(coreCol);

  // 4. High-speed plasma energy spears racing down the beam shaft
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const su = (time * (2.6 + (i % 3) * 0.6) + i * 0.37) % 1;
    const sx = x + (hash2(i * 3.1, 7.7) - 0.5) * bw * 0.82;
    const sy = top + su * span;
    const sLen = 28 + hash2(i, 19.3) * 52;
    g.strokeStyle = i % 2 === 0 ? coreColor : midColor;
    g.lineWidth = 1.6 + (i % 2) * 1.2;
    g.globalAlpha = Math.sin(su * Math.PI) * 0.85 * baseAlpha;
    g.beginPath();
    g.moveTo(sx, Math.max(top, sy - sLen));
    g.lineTo(sx, Math.min(bot, sy));
    g.stroke();
  }
  g.restore();

  // 5. Front glowing half of energy vortex rings wrapping across the beam
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const r of ringData) {
    g.strokeStyle = midColor;
    g.lineWidth = Math.max(2, bw * 0.11);
    g.globalAlpha = r.rA * 0.82 * baseAlpha;
    g.beginPath();
    g.ellipse(x, r.ry, r.rRx, r.rRy, 0, 0, Math.PI);
    g.stroke();

    g.strokeStyle = coreColor;
    g.lineWidth = Math.max(1, bw * 0.045);
    g.globalAlpha = r.rA * 0.95 * baseAlpha;
    g.beginPath();
    g.ellipse(x, r.ry, r.rRx, r.rRy, 0, 0.2, Math.PI - 0.2);
    g.stroke();
  }
  g.restore();

  // 6. Flaring surface impact dome & shockwave collar at (x, bot)
  const domeRx = bw * (1.28 + Math.sin(time * 36) * 0.09);
  const domeRy = bw * 0.82;

  g.save();
  g.globalCompositeOperation = 'lighter';
  // Outer impact shock halo
  const halo = g.createRadialGradient(x, bot, bw * 0.12, x, bot, domeRx * 1.65);
  halo.addColorStop(0, coreColor);
  halo.addColorStop(0.32, midColor);
  halo.addColorStop(0.68, outerColor);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = halo;
  g.globalAlpha = 0.78 * baseAlpha;
  g.beginPath();
  g.ellipse(x, bot, domeRx * 1.65, domeRy * 1.1, 0, 0, TAU);
  g.fill();
  g.restore();

  // Crisp cel plasma hemisphere dome
  g.fillStyle = midColor;
  g.globalAlpha = 0.86 * baseAlpha;
  g.beginPath();
  g.ellipse(x, bot, domeRx, domeRy, 0, Math.PI, TAU);
  g.ellipse(x, bot, domeRx, domeRy * 0.28, 0, 0, Math.PI);
  g.closePath();
  g.fill();

  g.fillStyle = coreColor;
  g.globalAlpha = baseAlpha;
  g.beginPath();
  g.ellipse(x, bot, domeRx * 0.62, domeRy * 0.62, 0, Math.PI, TAU);
  g.ellipse(x, bot, domeRx * 0.62, domeRy * 0.18, 0, 0, Math.PI);
  g.closePath();
  g.fill();

  // Surface energy shock ring around dome base
  g.strokeStyle = coreColor;
  g.lineWidth = Math.max(1.8, bw * 0.065);
  g.globalAlpha = 0.9 * baseAlpha;
  g.beginPath();
  g.ellipse(x, bot + 2, domeRx * 1.24, domeRy * 0.34, 0, 0.12, Math.PI - 0.12);
  g.stroke();

  g.restore();
}

/**
 * Soft sweeping Shinkai-style volumetric light shafts (God Rays).
 */
export function drawGodRays(g, W, H, opts = {}) {
  if (!(W > 0 && H > 0)) return;
  const {
    count = 5,
    angle = 0.35,
    color = 'rgba(255,250,220,0.14)',
    time = 0,
    originY = -40,
    maxWidth = 110,
  } = opts;

  const n = clamp(Math.round(count), 1, 14);
  const rayLen = Math.hypot(W, H) * 1.22;
  const dx = Math.sin(angle) * rayLen;
  const dy = Math.cos(angle) * rayLen;

  const baseAlpha = g.globalAlpha;
  g.save();
  g.globalCompositeOperation = 'lighter';

  for (let i = 0; i < n; i++) {
    const h0 = hash2(i * 4.7, 1.9);
    const h1 = hash2(i * 9.3, 5.1);
    const sway = Math.sin(time * (0.38 + h0 * 0.3) + i * 2.1) * 34;
    const baseX = (W * ((i + 0.35) / n)) - Math.sin(angle) * H * 0.22 + sway;
    const topW = maxWidth * (0.28 + h0 * 0.42);
    const botW = topW * (1.75 + h1 * 0.85);
    const pulse = 0.62 + 0.38 * Math.sin(time * (0.65 + h1 * 0.45) + i * 1.7);

    const grad = g.createLinearGradient(baseX, originY, baseX + dx * 0.72, originY + dy * 0.72);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.16, color);
    grad.addColorStop(0.62, color);
    grad.addColorStop(1, 'rgba(255,255,255,0)');

    g.globalAlpha = baseAlpha * pulse;
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(baseX - topW * 0.5, originY);
    g.lineTo(baseX + topW * 0.5, originY);
    g.lineTo(baseX + dx + botW * 0.5, originY + dy);
    g.lineTo(baseX + dx - botW * 0.5, originY + dy);
    g.closePath();
    g.fill();
  }

  g.restore();
}

/**
 * Organic perspective-foreshortened shimmering anime water caustic ribbons
 * (curved lens-tapered waves with natural horizon compression — never flat straight bars).
 */
export function drawWaterCaustics(g, x, y, w, h, opts = {}) {
  if (!(w > 2 && h > 2)) return;
  const {
    time = 0,
    color = 'rgba(255,255,255,0.22)',
    scale = 1,
    rows = 6,
    shimmer = 1,
  } = opts;

  const rowCount = clamp(Math.round(rows), 2, 14);
  const sc = Math.max(0.3, scale);

  const baseAlpha = g.globalAlpha;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();

  g.fillStyle = color;
  g.strokeStyle = color;
  g.lineCap = 'round';

  for (let r = 0; r < rowCount; r++) {
    // Perspective depth progression: tightly compressed near top horizon, wide near bottom foreground
    const tNorm = (r + 0.45) / rowCount;
    const depth = tNorm * tNorm; // quadratic perspective foreshortening
    const ry = y + 6 + depth * (h - 14);
    const persp = 0.34 + depth * 0.96;
    const segsInRow = Math.max(3, Math.round((4.5 - depth * 1.4) * (w / 420)));
    const speed = (14 + depth * 32) * (r % 2 === 0 ? 1 : -0.78);
    const spanW = w + 160 * sc;

    for (let s = 0; s < segsInRow; s++) {
      const h0 = hash2(r * 13.1 + s * 5.7, 2.3);
      const h1 = hash2(r * 3.9 + s * 11.3, 8.7);
      const rawX = ((s / segsInRow) * spanW + h0 * 95 + time * speed) % spanW;
      const cx = x - 80 * sc + (rawX < 0 ? rawX + spanW : rawX);
      const ribLen = (28 + h1 * 48) * persp * sc;
      const ribThick = (1.6 + depth * 3.6) * sc;
      const waveY = Math.sin(time * (2.1 + h0 * 1.6) + r * 1.9 + s * 2.4) * (2.2 + depth * 3.8);
      const arch = Math.sin(time * 1.8 + s * 3.1 + r) * (2.5 + depth * 4.5);

      const pulse = 0.48 + 0.52 * Math.sin(time * (2.4 + h1 * 2.2) * shimmer + r * 2.3 + s * 1.7);
      g.globalAlpha = baseAlpha * clamp(pulse * (0.55 + depth * 0.45), 0.1, 1);

      // Organic tapered lens-curve caustic ribbon
      const xL = cx - ribLen * 0.5;
      const xR = cx + ribLen * 0.5;
      const yC = ry + waveY;

      g.beginPath();
      g.moveTo(xL, yC);
      g.quadraticCurveTo(cx, yC - ribThick + arch * 0.55, xR, yC + arch * 0.25);
      g.quadraticCurveTo(cx, yC + ribThick + arch * 0.55, xL, yC);
      g.closePath();
      g.fill();

      // Occasional secondary shimmering caustic loop linking adjacent wave troughs
      if (h0 > 0.54 && depth > 0.2) {
        const subX = cx + ribLen * 0.28;
        const subY = yC + ribThick * 2.4;
        const subLen = ribLen * 0.44;
        g.globalAlpha *= 0.62;
        g.beginPath();
        g.moveTo(subX - subLen * 0.5, subY);
        g.quadraticCurveTo(subX, subY - ribThick * 0.65 - arch * 0.3, subX + subLen * 0.5, subY);
        g.quadraticCurveTo(subX, subY + ribThick * 0.65 - arch * 0.3, subX - subLen * 0.5, subY);
        g.closePath();
        g.fill();
      }
    }
  }

  g.restore();
}

/**
 * Crisp multi-layer Sakuga impact starburst with tapered outer pin-needles,
 * cel-shaded dual-layer jagged star, and key-animated hollowing fade-out.
 */
export function drawStarburst(g, x, y, opts = {}) {
  const {
    radius = 48,
    spikes = 13,
    rot = 0,
    progress = 0.3,
    coreColor = '#ffffff',
    shadeColor = '#c2bdff',
    accentColor = '#ff5fa8',
    inkColor = INK,
  } = opts;

  const k = clamp(progress, 0, 1);
  if (k <= 0.002 || k >= 0.998 || radius <= 1) return;

  const sp = clamp(Math.round(spikes), 5, 24);
  const pop = k < 0.24 ? easeOutBack(k / 0.24) : 1 + (k - 0.24) * 0.16;
  const R = radius * Math.max(0.05, pop);
  const hollow = clamp((k - 0.32) / 0.68, 0, 1);
  const hollowEase = easeInCubic(hollow);
  const fade = k > 0.78 ? 1 - (k - 0.78) / 0.22 : 1;

  const buildStarPath = (rad, turn, valleyScale, punchHole) => {
    const p = new Path2D();
    const total = sp * 2;
    for (let i = 0; i < total; i++) {
      const a = rot + turn + (i / total) * TAU;
      const isValley = i % 2 === 1;
      const m = isValley
        ? (0.34 + hash2(sp + i * 3.1, 4.7) * 0.17) * valleyScale
        : 0.76 + hash2(sp + i * 5.3, 1.9) * 0.38;
      const rr = rad * m;
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      if (i === 0) p.moveTo(px, py);
      else p.lineTo(px, py);
    }
    p.closePath();

    // Inner hollowing star cutout as burst dissipates (hand-drawn Sakuga snap-out)
    if (punchHole > 0.04) {
      const holeR = rad * clamp(punchHole * 0.92, 0.04, 0.94);
      for (let i = total - 1; i >= 0; i--) {
        const a = rot + turn + (i / total) * TAU;
        const isValley = i % 2 === 1;
        const m = isValley
          ? 0.42 + hash2(sp + i * 3.1, 4.7) * 0.16
          : 0.8 + hash2(sp + i * 5.3, 1.9) * 0.25;
        const rr = holeR * m;
        const px = x + Math.cos(a) * rr;
        const py = y + Math.sin(a) * rr;
        if (i === total - 1) p.moveTo(px, py);
        else p.lineTo(px, py);
      }
      p.closePath();
    }
    return p;
  };

  const baseAlpha = g.globalAlpha * fade;
  g.save();
  g.globalAlpha = baseAlpha;
  g.lineJoin = 'miter';
  g.miterLimit = 4;

  // 1. Additive luminous impact flash core on initial hit
  if (k < 0.36) {
    const flashA = 1 - k / 0.36;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const rg = g.createRadialGradient(x, y, 0, x, y, R * 1.15);
    rg.addColorStop(0, coreColor);
    rg.addColorStop(0.45, accentColor);
    rg.addColorStop(1, 'rgba(255,95,168,0)');
    g.globalAlpha = 0.55 * flashA * baseAlpha;
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, y, R * 1.15, 0, TAU);
    g.fill();
    g.restore();
  }

  // 2. Razor-sharp tapered outer accent pin-needles
  const pinCount = 9;
  const pinBase = R * (0.56 + hollowEase * 0.82);
  g.fillStyle = accentColor;
  g.beginPath();
  for (let i = 0; i < pinCount; i++) {
    const a = rot + (i / pinCount) * TAU + (hash2(i * 7.3, sp) - 0.5) * 0.36;
    const tipR = R * (1.28 + hash2(sp, i * 11.7) * 0.54);
    if (tipR <= pinBase + 1.5) continue;
    const hw = (0.032 + hash2(i * 2.9, 13.1) * 0.026) * (1 - hollowEase * 0.55);
    g.moveTo(x + Math.cos(a - hw) * pinBase, y + Math.sin(a - hw) * pinBase);
    g.lineTo(x + Math.cos(a) * tipR, y + Math.sin(a) * tipR);
    g.lineTo(x + Math.cos(a + hw) * pinBase, y + Math.sin(a + hw) * pinBase);
    g.closePath();
  }
  g.fill();

  // 3. Secondary shadow/back rotated star
  const valleyGrow = 1 + hollowEase * 0.72;
  const backStar = buildStarPath(R * 1.14, 0.21, valleyGrow, hollowEase * 0.88);
  g.fillStyle = shadeColor;
  g.fill(backStar, 'evenodd');
  if (inkColor) {
    g.strokeStyle = inkColor;
    g.lineWidth = Math.max(1.0, 1.8 * (1 - hollowEase * 0.45));
    g.stroke(backStar);
  }

  // 4. Primary cel-shaded bright foreground impact star
  const frontStar = buildStarPath(R * 0.86, 0, valleyGrow, hollowEase * 0.96);
  if (inkColor) {
    g.strokeStyle = inkColor;
    g.lineWidth = Math.max(1.2, 2.8 * (1 - hollowEase * 0.45));
    g.stroke(frontStar);
  }
  g.save();
  g.clip(frontStar, 'evenodd');
  g.fillStyle = shadeColor;
  g.fill(frontStar, 'evenodd');
  g.translate(-R * 0.055, -R * 0.075);
  g.fillStyle = coreColor;
  g.fill(frontStar, 'evenodd');
  g.restore();

  g.restore();
}

/**
 * Sharp tapered triangular manga concentration lines (集中線 / shuchu-sen):
 * wide at screen perimeter, razor-thin needles pointing inward toward (cx, cy).
 */
export function drawSpeedLines(g, W, H, opts = {}) {
  if (!(W > 0 && H > 0)) return;
  const {
    cx = W * 0.5,
    cy = H * 0.5,
    innerR = Math.min(W, H) * 0.36,
    count = 36,
    color = INK,
    alpha = 0.28,
    time = 0,
    seed = 0,
    thickness = 3.2,
  } = opts;

  if (alpha <= 0.005 || count <= 0) return;

  const n = clamp(Math.round(count), 6, 120);
  const outerR = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) * 1.08 + 24;
  // Quantize to ~15fps for authentic hand-inked anime "on-twos" vibration energy
  const frameStep = Math.floor(time * 15) + (Number(seed) || 0);

  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.fillStyle = color;
  g.beginPath();

  for (let i = 0; i < n; i++) {
    const h0 = hash2(i * 3.7 + frameStep * 1.13, 2.1);
    const h1 = hash2(i * 9.1, frameStep * 0.71 + 5.3);
    const h2 = hash2(i * 5.3 + 11.7, frameStep * 1.37);

    const a = (i / n) * TAU + (h0 - 0.5) * (TAU / n) * 0.78;
    const tipR = Math.max(12, innerR * (0.78 + h1 * 0.44));
    const halfBase = Math.max(0.8, thickness * (0.45 + h2 * 1.45));
    const halfAng = halfBase / outerR;

    const tx = cx + Math.cos(a) * tipR;
    const ty = cy + Math.sin(a) * tipR;
    const bx1 = cx + Math.cos(a - halfAng) * outerR;
    const by1 = cy + Math.sin(a - halfAng) * outerR;
    const bx2 = cx + Math.cos(a + halfAng) * outerR;
    const by2 = cy + Math.sin(a + halfAng) * outerR;

    g.moveTo(tx, ty);
    g.lineTo(bx1, by1);
    g.lineTo(bx2, by2);
    g.closePath();
  }

  g.fill();
  g.restore();
}

/**
 * Draws one of the 6 traced Japanese calligraphy SFX stamps ('don', 'gogo', 'kachi', 'pon', 'shu', 'zuza')
 * via cached high-DPI offscreen canvases (single fast drawImage strictly inside the stage canvas).
 */
export function drawKanjiStamp(g, wordKey, x, y, opts = {}) {
  const {
    scale = 1,
    rot = -0.14,
    fill = INK,
    fillEnd = null,
    outline = '#ffffff',
    outerOutline = INK,
    halftone = false,
    alpha = 1,
  } = opts;

  if (alpha <= 0.01 || scale <= 0.01) return;
  const key = String(wordKey || '').toLowerCase();
  const baked = _bakeKanji(key, fill, fillEnd, outline, outerOutline, !!halftone);

  // Base visual width ~136px at scale=1 for punchy stage readability
  const baseWidth = 136;

  if (baked) {
    const k0 = (baseWidth / baked.w) * scale;
    const dw = baked.canvas.width * k0;
    const dh = baked.canvas.height * k0;

    g.save();
    g.globalAlpha *= clamp(alpha, 0, 1);
    g.translate(x, y);
    g.rotate(rot);
    g.drawImage(baked.canvas, -dw * 0.5, -dh * 0.5, dw, dh);
    g.restore();
    return;
  }

  // Fallback for headless/non-DOM environments
  const s = _getWord(key);
  if (!s || !s.p) return;
  const k0 = (baseWidth / s.w) * scale;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.rotate(rot);
  g.scale(k0, k0);
  g.translate(-s.w * 0.5, -s.h * 0.5);
  g.lineJoin = 'round';
  if (outerOutline) {
    g.strokeStyle = outerOutline;
    g.lineWidth = s.w * 0.08;
    g.stroke(s.p);
  }
  if (outline) {
    g.strokeStyle = outline;
    g.lineWidth = s.w * 0.04;
    g.stroke(s.p);
  }
  g.fillStyle = fill;
  g.fill(s.p);
  g.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
//  4. CRAFTED ANIME PARTICLE & KIRA RENDERERS (internal helpers)
// ═══════════════════════════════════════════════════════════════════════════

function _drawParticle(g, p) {
  const k = clamp(p.t / p.life, 0, 1);
  const shrink = k > 0.65 ? 1 - easeInCubic((k - 0.65) / 0.35) : Math.min(1, k * 10);
  const sz = p.size * shrink;
  if (sz <= 0.35) return;

  const alpha = (k > 0.72 ? 1 - (k - 0.72) / 0.28 : 1) * p.alpha;
  if (alpha <= 0.01) return;

  const baseAlpha = g.globalAlpha * alpha;
  g.save();
  g.globalAlpha = baseAlpha;
  g.translate(p.x, p.y);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  switch (p.kind) {
    case 'droplet': {
      // Gravity-arced anime teardrop oriented along flight velocity
      const ang = Math.atan2(p.vy, p.vx);
      g.rotate(ang);
      g.beginPath();
      g.moveTo(-sz * 2.5, 0);
      g.quadraticCurveTo(-sz * 0.55, -sz * 0.98, sz * 0.52, -sz * 0.84);
      g.arc(sz * 0.42, 0, sz * 0.88, -1.35, 1.35);
      g.quadraticCurveTo(-sz * 0.55, sz * 0.98, -sz * 2.5, 0);
      g.closePath();
      g.fillStyle = p.color;
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = Math.max(1.0, sz * 0.28);
      g.stroke();
      // Specular white highlight bean
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(sz * 0.32, -sz * 0.26, sz * 0.42, sz * 0.2, -0.2, 0, TAU);
      g.fill();
      break;
    }

    case 'spark': {
      // High-velocity glowing anime speed streak oriented along flight vector
      const ang = Math.atan2(p.vy, p.vx);
      const speed = Math.hypot(p.vx, p.vy);
      const len = Math.max(sz * 1.8, Math.min(sz * 5.2, speed * 0.048));
      g.rotate(ang);

      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = p.accent || p.color;
      g.globalAlpha = 0.5 * baseAlpha;
      g.beginPath();
      g.moveTo(len * 0.75, 0);
      g.lineTo(-len * 0.25, -sz * 0.82);
      g.lineTo(-len * 1.15, 0);
      g.lineTo(-len * 0.25, sz * 0.82);
      g.closePath();
      g.fill();
      g.restore();

      g.fillStyle = p.color;
      g.beginPath();
      g.moveTo(len * 0.68, 0);
      g.lineTo(-len * 0.15, -sz * 0.46);
      g.lineTo(-len * 0.95, 0);
      g.lineTo(-len * 0.15, sz * 0.46);
      g.closePath();
      g.fill();

      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(len * 0.52, 0);
      g.lineTo(-len * 0.08, -sz * 0.22);
      g.lineTo(-len * 0.55, 0);
      g.lineTo(-len * 0.08, sz * 0.22);
      g.closePath();
      g.fill();
      break;
    }

    case 'leaf': {
      // Cel-shaded anime fluttering leaf with central vein and indigo ink outline
      const flutter = Math.sin(p.t * 8.5 + p.ph);
      g.rotate(p.rot + flutter * 0.55);
      g.scale(1, 0.52 + Math.abs(Math.cos(p.t * 4.5 + p.ph)) * 0.48);

      g.beginPath();
      g.moveTo(-sz * 1.45, 0);
      g.quadraticCurveTo(-sz * 0.2, -sz * 0.95, sz * 1.45, 0);
      g.quadraticCurveTo(-sz * 0.2, sz * 0.95, -sz * 1.45, 0);
      g.closePath();
      g.fillStyle = p.color;
      g.fill();

      // Lower-half cel shadow
      g.save();
      g.clip();
      g.fillStyle = p.accent || _tintHex(p.color, 0.72, '#2d8a5e');
      g.fillRect(-sz * 2, 0, sz * 4, sz * 2);
      g.restore();

      g.strokeStyle = INK;
      g.lineWidth = Math.max(1.1, sz * 0.22);
      g.stroke();

      // Central midrib vein
      g.beginPath();
      g.moveTo(-sz * 1.25, 0);
      g.quadraticCurveTo(0, -sz * 0.12, sz * 1.1, 0);
      g.lineWidth = Math.max(0.8, sz * 0.14);
      g.stroke();
      break;
    }

    case 'petal': {
      // Japanese sakura cherry blossom petal with signature V-notch & soft cel blush
      const tumble = 0.42 + 0.58 * Math.abs(Math.cos(p.t * 5.2 + p.ph));
      g.rotate(p.rot + Math.sin(p.t * 4 + p.ph) * 0.45);
      g.scale(1, tumble);

      g.beginPath();
      g.moveTo(-sz * 1.15, 0);
      g.bezierCurveTo(-sz * 0.65, -sz * 0.92, sz * 0.55, -sz * 0.98, sz * 1.12, -sz * 0.28);
      g.lineTo(sz * 0.72, 0); // Sakura petal tip V-notch
      g.lineTo(sz * 1.12, sz * 0.28);
      g.bezierCurveTo(sz * 0.55, sz * 0.98, -sz * 0.65, sz * 0.92, -sz * 1.15, 0);
      g.closePath();

      g.fillStyle = p.color;
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = p.accent || '#ff94c8';
      g.globalAlpha = 0.55 * baseAlpha;
      g.beginPath();
      g.arc(-sz * 0.85, 0, sz * 0.95, 0, TAU);
      g.fill();
      g.restore();

      g.strokeStyle = INK;
      g.lineWidth = Math.max(0.95, sz * 0.19);
      g.stroke();
      break;
    }

    case 'coin': {
      // Spinning 3D foreshortened anime gold coin with rim depth & glint
      const spinCos = Math.cos(p.t * 11 + p.ph);
      const sx = Math.max(0.18, Math.abs(spinCos));
      g.rotate(p.rot * 0.25);

      // 3D rim edge thickness
      const rimOff = (spinCos >= 0 ? -1 : 1) * sz * 0.24;
      g.fillStyle = p.accent || '#d4861e';
      g.strokeStyle = INK;
      g.lineWidth = Math.max(1.2, sz * 0.24);
      g.beginPath();
      g.ellipse(rimOff, 0, sz * sx, sz, 0, 0, TAU);
      g.fill();
      g.stroke();

      // Coin face
      g.fillStyle = p.color;
      g.beginPath();
      g.ellipse(0, 0, sz * sx, sz, 0, 0, TAU);
      g.fill();
      g.stroke();

      // Inner engraved vertical gleam/emblem
      if (sx > 0.38) {
        g.strokeStyle = '#fff9d6';
        g.lineWidth = Math.max(1.0, sz * 0.18);
        g.beginPath();
        g.ellipse(-sz * 0.12 * sx, -sz * 0.12, sz * 0.52 * sx, sz * 0.56, 0, -2.5, -0.5);
        g.stroke();
      }
      break;
    }

    case 'bubble': {
      // Translucent cel anime bubble with iridescent rim & crescent specular highlight
      g.fillStyle = 'rgba(210, 248, 255, 0.26)';
      g.beginPath();
      g.arc(0, 0, sz, 0, TAU);
      g.fill();

      // Soft inner lower bounce glow
      g.strokeStyle = p.accent || '#ff8fd0';
      g.lineWidth = Math.max(1.0, sz * 0.22);
      g.beginPath();
      g.arc(0, 0, sz * 0.78, 0.25, 1.35);
      g.stroke();

      // Crisp main bubble contour
      g.strokeStyle = p.color;
      g.lineWidth = Math.max(1.2, sz * 0.2);
      g.beginPath();
      g.arc(0, 0, sz, 0, TAU);
      g.stroke();

      // Delicate indigo anime edge touch
      g.strokeStyle = INK;
      g.globalAlpha = 0.45 * baseAlpha;
      g.lineWidth = Math.max(0.75, sz * 0.12);
      g.stroke();
      g.globalAlpha = baseAlpha;

      // Iconic anime curved top-left white highlight bean + dot
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(-sz * 0.36, -sz * 0.36, sz * 0.34, sz * 0.18, -0.78, 0, TAU);
      g.fill();
      g.beginPath();
      g.arc(-sz * 0.12, -sz * 0.58, sz * 0.1, 0, TAU);
      g.fill();
      break;
    }

    case 'feather': {
      // Graceful curved anime wing feather with central quill & barb notch
      g.rotate(p.rot + Math.sin(p.t * 3.8 + p.ph) * 0.35);
      g.beginPath();
      g.moveTo(-sz * 1.75, sz * 0.12);
      g.bezierCurveTo(-sz * 0.9, -sz * 0.78, sz * 0.55, -sz * 0.85, sz * 1.65, -sz * 0.08);
      g.bezierCurveTo(sz * 0.75, sz * 0.62, sz * 0.2, sz * 0.58, -sz * 0.12, sz * 0.42);
      g.lineTo(-sz * 0.35, sz * 0.15); // Barb notch
      g.lineTo(-sz * 0.48, sz * 0.46);
      g.quadraticCurveTo(-sz * 1.05, sz * 0.45, -sz * 1.75, sz * 0.12);
      g.closePath();

      g.fillStyle = p.color;
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = Math.max(1.0, sz * 0.19);
      g.stroke();

      // Curved quill shaft
      g.strokeStyle = p.accent || INK;
      g.lineWidth = Math.max(0.85, sz * 0.13);
      g.beginPath();
      g.moveTo(-sz * 1.95, sz * 0.18);
      g.quadraticCurveTo(-sz * 0.1, -sz * 0.14, sz * 1.45, -sz * 0.06);
      g.stroke();
      break;
    }

    case 'star': {
      // Crisp 5-point cel-shaded manga star with bold ink outline
      g.rotate(p.rot);
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU - Math.PI * 0.5;
        const r = i % 2 === 0 ? sz * 1.25 : sz * 0.54;
        if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      g.fillStyle = p.color;
      g.fill();

      g.save();
      g.clip();
      g.fillStyle = p.accent || '#ff9944';
      g.beginPath();
      g.arc(sz * 0.55, sz * 0.65, sz * 1.1, 0, TAU);
      g.fill();
      g.restore();

      g.strokeStyle = INK;
      g.lineWidth = Math.max(1.2, sz * 0.24);
      g.stroke();
      break;
    }

    case 'rune': {
      // Glowing arcane geometric diamond/cross sigil with additive neon halo
      g.rotate(p.rot);
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = p.color;
      g.globalAlpha = 0.5 * baseAlpha;
      g.lineWidth = Math.max(2.4, sz * 0.45);
      g.beginPath();
      g.moveTo(0, -sz * 1.35);
      g.lineTo(sz * 0.92, 0);
      g.lineTo(0, sz * 1.35);
      g.lineTo(-sz * 0.92, 0);
      g.closePath();
      g.stroke();
      g.restore();

      // Inner arcane sigil strokes
      g.strokeStyle = p.color;
      g.lineWidth = Math.max(1.3, sz * 0.22);
      g.beginPath();
      g.moveTo(0, -sz * 1.32);
      g.lineTo(sz * 0.88, 0);
      g.lineTo(0, sz * 1.32);
      g.lineTo(-sz * 0.88, 0);
      g.closePath();
      // Internal rune cross-bar
      g.moveTo(0, -sz * 0.88);
      g.lineTo(0, sz * 0.88);
      g.moveTo(-sz * 0.48, -sz * 0.15);
      g.lineTo(sz * 0.48, sz * 0.15);
      g.stroke();

      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(0, 0, Math.max(1.1, sz * 0.22), 0, TAU);
      g.fill();
      break;
    }

    case 'ink': {
      // Organic sumi-e calligraphy ink splat with stretched velocity tail + satellite dot
      const ang = Math.atan2(p.vy, p.vx);
      g.rotate(ang);
      g.fillStyle = p.color === '#ffd84d' ? INK : p.color;
      g.beginPath();
      g.moveTo(-sz * 2.1, 0);
      g.bezierCurveTo(-sz * 0.65, -sz * 0.72, sz * 0.15, -sz * 1.05, sz * 0.85, -sz * 0.58);
      g.bezierCurveTo(sz * 1.25, -sz * 0.2, sz * 1.15, sz * 0.48, sz * 0.65, sz * 0.78);
      g.bezierCurveTo(-sz * 0.05, sz * 1.08, -sz * 0.8, sz * 0.55, -sz * 2.1, 0);
      g.closePath();
      g.fill();

      // Tiny trailing satellite ink bead
      g.beginPath();
      g.arc(-sz * 2.55, sz * 0.25, sz * 0.28, 0, TAU);
      g.fill();
      break;
    }

    case 'ember': {
      // Rising blazing cinder with white-hot core and additive fire aura
      const flick = 0.82 + 0.32 * Math.sin(p.t * 28 + p.ph);
      const ang = Math.atan2(p.vy, p.vx);
      g.rotate(ang);

      g.save();
      g.globalCompositeOperation = 'lighter';
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, sz * 2.4 * flick);
      rg.addColorStop(0, '#fff7cc');
      rg.addColorStop(0.4, p.color);
      rg.addColorStop(1, 'rgba(255,60,10,0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(0, 0, sz * 2.4 * flick, 0, TAU);
      g.fill();
      g.restore();

      g.fillStyle = p.color;
      g.beginPath();
      g.moveTo(sz * 1.45, 0);
      g.quadraticCurveTo(0, -sz * 0.62, -sz * 1.35, 0);
      g.quadraticCurveTo(0, sz * 0.62, sz * 1.45, 0);
      g.closePath();
      g.fill();

      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(sz * 0.22, 0, sz * 0.55, sz * 0.24, 0, 0, TAU);
      g.fill();
      break;
    }

    case 'shard': {
      // Tumbling cel-shaded anime crystal shard with internal facet crease
      g.rotate(p.rot);
      const j0 = 0.82 + hash2(p.ph, 1.1) * 0.36;
      const j1 = 0.82 + hash2(p.ph, 2.7) * 0.36;
      const pts = [
        [-sz * 1.45 * j0, sz * 0.12],
        [-sz * 0.52, -sz * 0.78 * j1],
        [sz * 1.28 * j1, -sz * 0.42],
        [sz * 1.52 * j0, sz * 0.18],
        [sz * 0.38, sz * 0.82 * j0],
      ];

      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.closePath();

      // Base shadow facet
      g.fillStyle = p.accent || '#b8b3ff';
      g.fill();

      // Upper lit facet
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      g.lineTo(pts[1][0], pts[1][1]);
      g.lineTo(pts[2][0], pts[2][1]);
      g.lineTo(pts[4][0], pts[4][1]);
      g.closePath();
      g.fillStyle = p.color;
      g.fill();

      // Outer ink silhouette & internal facet ridge line
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.closePath();
      g.strokeStyle = INK;
      g.lineWidth = Math.max(1.15, sz * 0.22);
      g.stroke();

      g.beginPath();
      g.moveTo(pts[1][0], pts[1][1]);
      g.lineTo(pts[4][0], pts[4][1]);
      g.lineWidth = Math.max(0.85, sz * 0.15);
      g.stroke();
      break;
    }

    case 'heart': {
      // Plump cel-shaded kawaii anime heart with glossy highlight bean
      g.rotate(Math.sin(p.t * 4.5 + p.ph) * 0.22);
      const s = sz * 1.05;
      g.beginPath();
      g.moveTo(0, s * 0.92);
      g.bezierCurveTo(-s * 1.32, s * 0.18, -s * 1.22, -s * 0.96, -s * 0.45, -s * 0.96);
      g.bezierCurveTo(-s * 0.12, -s * 0.96, 0, -s * 0.62, 0, -s * 0.44);
      g.bezierCurveTo(0, -s * 0.62, s * 0.12, -s * 0.96, s * 0.45, -s * 0.96);
      g.bezierCurveTo(s * 1.22, -s * 0.96, s * 1.32, s * 0.18, 0, s * 0.92);
      g.closePath();

      g.fillStyle = p.color;
      g.fill();

      // Right-bottom cel shadow crescent
      g.save();
      g.clip();
      g.fillStyle = p.accent || _tintHex(p.color, 0.78, '#d9367a');
      g.beginPath();
      g.arc(s * 0.55, s * 0.55, s * 0.95, 0, TAU);
      g.fill();
      g.restore();

      g.strokeStyle = INK;
      g.lineWidth = Math.max(1.15, sz * 0.22);
      g.stroke();

      // Glossy top-left highlight bean
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(-s * 0.48, -s * 0.46, s * 0.26, s * 0.14, -0.65, 0, TAU);
      g.fill();
      break;
    }

    default: {
      // Styled diamond glint fallback (never a plain flat circle)
      g.rotate(p.rot);
      g.fillStyle = p.color;
      g.strokeStyle = INK;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(0, -sz);
      g.lineTo(sz * 0.72, 0);
      g.lineTo(0, sz);
      g.lineTo(-sz * 0.72, 0);
      g.closePath();
      g.fill();
      g.stroke();
      break;
    }
  }

  g.restore();
}

function _drawKiraGlint(g, x, y, radius, k, t, color, accent) {
  const s = radius * Math.pow(Math.sin(clamp(k, 0, 1) * Math.PI), 0.58);
  if (s <= 0.6) return;
  const q = s * 0.17;

  g.save();
  g.translate(x, y);
  g.rotate(Math.sin(t * 3.8) * 0.22);

  // Soft additive star bloom
  g.save();
  g.globalCompositeOperation = 'lighter';
  const rg = g.createRadialGradient(0, 0, 0, 0, 0, s * 1.15);
  rg.addColorStop(0, color);
  rg.addColorStop(0.45, accent);
  rg.addColorStop(1, 'rgba(255,95,168,0)');
  g.globalAlpha = 0.48;
  g.fillStyle = rg;
  g.beginPath();
  g.arc(0, 0, s * 1.15, 0, TAU);
  g.fill();
  g.restore();

  // Four-point curved anime diamond sparkle
  g.beginPath();
  g.moveTo(0, -s * 1.12);
  g.quadraticCurveTo(q, -q, s * 0.82, 0);
  g.quadraticCurveTo(q, q, 0, s * 1.12);
  g.quadraticCurveTo(-q, q, -s * 0.82, 0);
  g.quadraticCurveTo(-q, -q, 0, -s * 1.12);
  g.closePath();

  g.fillStyle = color;
  g.fill();
  g.strokeStyle = accent;
  g.lineWidth = Math.max(1.2, s * 0.16);
  g.lineJoin = 'round';
  g.stroke();

  // Tiny crisp companion micro-glint
  if (s > 4.5) {
    const ms = s * 0.28;
    const mx = s * 0.72;
    const my = -s * 0.68;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(mx, my - ms);
    g.lineTo(mx + ms * 0.65, my);
    g.lineTo(mx, my + ms);
    g.lineTo(mx - ms * 0.65, my);
    g.closePath();
    g.fill();
  }

  g.restore();
}

function _drawImpactFrameOverlay(g, W, H, frame) {
  const k = clamp(frame.t / frame.dur, 0, 1);
  if (k >= 1) return;
  const invK = 1 - k;
  const cx = W * 0.5;
  const cy = H * 0.5;

  g.save();
  switch (frame.style) {
    case 'invert': {
      // Classic Sakuga single-beat negative flash + razor contrast speedlines
      if (k < 0.6) {
        g.globalCompositeOperation = 'difference';
        g.fillStyle = '#ffffff';
        g.globalAlpha = clamp(1 - k * 0.75, 0.35, 1);
        g.fillRect(0, 0, W, H);
      }
      g.globalCompositeOperation = 'source-over';
      drawSpeedLines(g, W, H, {
        cx, cy,
        innerR: Math.min(W, H) * 0.3,
        count: 48,
        color: k < 0.5 ? '#ffffff' : INK,
        alpha: 0.75 * invK,
        time: frame.t * 2,
        thickness: 5.5,
      });
      break;
    }

    case 'crimson': {
      // Trigger-style crimson keyframe flash with blazing white-hot concentration lines
      g.fillStyle = k < 0.42 ? '#d9143c' : '#1b0818';
      g.globalAlpha = (k < 0.42 ? 0.52 : 0.36) * invK;
      g.fillRect(0, 0, W, H);
      drawSpeedLines(g, W, H, {
        cx, cy,
        innerR: Math.min(W, H) * 0.28,
        count: 52,
        color: k < 0.45 ? '#ffffff' : '#ff3366',
        alpha: 0.82 * invK,
        time: frame.t * 2.4,
        thickness: 5.8,
      });
      // Dramatic rim flash vignette
      g.strokeStyle = '#ff3366';
      g.lineWidth = 14 * invK;
      g.globalAlpha = 0.7 * invK;
      g.strokeRect(0, 0, W, H);
      break;
    }

    case 'cyber': {
      // High-energy cyan/magenta chromatic split strobe & scanlines
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = k < 0.45 ? '#00f0ff' : '#ff2e93';
      g.globalAlpha = 0.32 * invK;
      g.fillRect(0, 0, W, H);

      // Horizontal glitch cut bars
      g.fillStyle = '#ffffff';
      g.globalAlpha = 0.45 * invK;
      for (let i = 0; i < 7; i++) {
        const gy = hash2(i * 4.3, Math.floor(frame.t * 60)) * H;
        const gh = 2 + hash2(i, 9.7) * 8;
        g.fillRect(0, gy, W, gh);
      }
      g.restore();

      drawSpeedLines(g, W, H, {
        cx, cy,
        innerR: Math.min(W, H) * 0.32,
        count: 44,
        color: k < 0.5 ? '#00f0ff' : '#ff2e93',
        alpha: 0.72 * invK,
        time: frame.t * 3,
        thickness: 4.5,
      });
      break;
    }

    case 'gold': {
      // Celestial golden impact flash + radiant sunburst rays
      g.save();
      g.globalCompositeOperation = 'lighter';
      const rg = g.createRadialGradient(cx, cy, 10, cx, cy, Math.max(W, H) * 0.75);
      rg.addColorStop(0, `rgba(255, 255, 235, ${0.82 * invK})`);
      rg.addColorStop(0.5, `rgba(255, 212, 74, ${0.46 * invK})`);
      rg.addColorStop(1, 'rgba(255, 160, 20, 0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, W, H);
      g.restore();

      drawSpeedLines(g, W, H, {
        cx, cy,
        innerR: Math.min(W, H) * 0.28,
        count: 46,
        color: '#fff6c4',
        alpha: 0.78 * invK,
        time: frame.t * 2,
        thickness: 5.2,
      });
      break;
    }

    case 'noir':
    default: {
      // High-contrast monochrome manga Impact Frame (stark white beat -> deep indigo beat)
      if (k < 0.46) {
        g.fillStyle = '#ffffff';
        g.globalAlpha = 0.76 * (1 - k * 0.65);
        g.fillRect(0, 0, W, H);
        drawSpeedLines(g, W, H, {
          cx, cy,
          innerR: Math.min(W, H) * 0.26,
          count: 54,
          color: INK,
          alpha: 0.88,
          time: frame.t * 2,
          thickness: 6.2,
        });
      } else {
        const sub = (k - 0.46) / 0.54;
        g.fillStyle = INK;
        g.globalAlpha = 0.54 * (1 - sub);
        g.fillRect(0, 0, W, H);
        drawSpeedLines(g, W, H, {
          cx, cy,
          innerR: Math.min(W, H) * 0.3,
          count: 54,
          color: '#ffffff',
          alpha: 0.88 * (1 - sub),
          time: frame.t * 2,
          thickness: 5.6,
        });
      }
      break;
    }
  }
  g.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
//  5. STATEFUL STAGE VFX ENGINE (Bounded Pools, 60fps Budget, Stage-Confined)
// ═══════════════════════════════════════════════════════════════════════════

const MAX_PARTICLES = 240;
const MAX_TRANSIENTS = 88;
const MAX_BACK_FX = 36;
const TRANSIENT_KIND_CAPS = {
  smoke: 22,
  splashCrown: 10,
  shockRing: 16,
  starburst: 14,
  slash: 12,
  lightning: 12,
  kira: 24,
  kanji: 8,
};
const _REDUCED_MOTION = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export class StageVFXEngine {
  constructor() {
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.hitStopTimer = 0;
    this.impactFrame = null;

    this._time = 0;
    this._seedSeq = 1;
    this._backFx = [];     // Ripples & underwater glow flares (bounded <= MAX_BACK_FX)
    this._transients = []; // Splash crowns, starbursts, slashes, lightning, smoke puffs, kiras, kanjis (priority-capped)
    this._particles = [];  // Crafted anime particles & splash droplets (bounded <= MAX_PARTICLES)
  }

  _nextSeed() {
    this._seedSeq = (this._seedSeq % 9973) + 1;
    return this._seedSeq;
  }

  _pushBounded(arr, item, maxLen) {
    if (arr === this._transients && item?.kind && TRANSIENT_KIND_CAPS[item.kind]) {
      const cap = TRANSIENT_KIND_CAPS[item.kind];
      let count = 0;
      let firstIdx = -1;
      for (let i = 0; i < arr.length; i++) {
        if (arr[i].kind === item.kind) {
          if (firstIdx < 0) firstIdx = i;
          count++;
        }
      }
      if (count >= cap && firstIdx >= 0) {
        arr.splice(firstIdx, 1);
      } else if (arr.length >= maxLen) {
        // Evict lowest-priority ambient transient first so hero kanji/starburst/lightning survive!
        const victim = arr.findIndex((t) => t.kind === 'smoke' || t.kind === 'kira' || t.kind === 'shockRing');
        arr.splice(victim >= 0 ? victim : 0, 1);
      }
      arr.push(item);
      return;
    }
    if (arr.length >= maxLen) {
      arr.shift();
    }
    arr.push(item);
  }

  clear() {
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.hitStopTimer = 0;
    this.impactFrame = null;
    this._backFx.length = 0;
    this._transients.length = 0;
    this._particles.length = 0;
  }

  addCameraShake(amount) {
    if (_REDUCED_MOTION()) return;
    const a = Number(amount) || 0;
    if (a <= 0) return;
    this.shake = Math.min(28, Math.max(this.shake, a) + Math.min(this.shake, a) * 0.25);
  }

  triggerImpactFrame(duration = 0.12, style = 'noir', hitStop = 0.04) {
    if (_REDUCED_MOTION()) return;
    const dur = Math.max(0.03, Number(duration) || 0.12);
    this.impactFrame = { t: 0, dur, style: style || 'noir' };
    if (hitStop > 0) {
      this.hitStopTimer = Math.max(this.hitStopTimer, hitStop);
    }
  }

  /**
   * Advances all VFX state. Returns `simDt` (dt * 0.08 during brief anime hit-stop, else dt).
   */
  update(rawDt) {
    const dt = clamp(Number(rawDt) || 0, 0, 0.05);
    this._time += dt;

    // 1. Hit-stop timing (pauses/slows world & VFX motion briefly on massive impacts)
    let simDt = dt;
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      simDt = dt * 0.08;
    }

    // 2. Impact frame advances on real-time clock so it snaps cleanly during hit-stop
    if (this.impactFrame) {
      this.impactFrame.t += dt;
      if (this.impactFrame.t >= this.impactFrame.dur) {
        this.impactFrame = null;
      }
    }

    // 3. Damped high-energy camera shake (active even during hit-stop!)
    if (this.shake > 0.12) {
      const decay = Math.max(24, this.shake * 4.6);
      this.shake = Math.max(0, this.shake - dt * decay);
      const ang = this._time * 68 + Math.random() * 1.4;
      const mag = this.shake * (0.62 + Math.random() * 0.38);
      this.shakeX = Math.cos(ang) * mag;
      this.shakeY = Math.sin(ang * 1.17) * mag * 0.85;
    } else {
      this.shake = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    // 4. Compact & step back-layer FX
    let wIdx = 0;
    for (let i = 0; i < this._backFx.length; i++) {
      const fx = this._backFx[i];
      fx.t += simDt;
      if (fx.t < fx.dur) {
        this._backFx[wIdx++] = fx;
      }
    }
    this._backFx.length = wIdx;

    // 5. Compact & step front-layer transient animations
    wIdx = 0;
    for (let i = 0; i < this._transients.length; i++) {
      const tr = this._transients[i];
      if (tr.delay > 0) {
        tr.delay -= simDt;
        this._transients[wIdx++] = tr;
        continue;
      }
      tr.t += simDt;
      // Spring physics step for Kanji stamps (snappy overshoot + settle!)
      if (tr.kind === 'kanji') {
        const subSteps = Math.max(1, Math.ceil(simDt / 0.008));
        const h = simDt / subSteps;
        for (let s = 0; s < subSteps; s++) {
          tr.sv += (-520 * (tr.sx - 1) - 18 * tr.sv) * h;
          tr.sx += tr.sv * h;
        }
      }
      if (tr.t < tr.dur) {
        this._transients[wIdx++] = tr;
      }
    }
    this._transients.length = wIdx;

    // 6. Compact & step particles (zero array allocation per frame)
    wIdx = 0;
    for (let i = 0; i < this._particles.length; i++) {
      const p = this._particles[i];
      p.t += simDt;
      if (p.t >= p.life) continue;

      const dragStep = Math.pow(p.drag, simDt * 60);
      p.vx *= dragStep;
      p.vy = p.vy * dragStep + p.grav * simDt;

      // Gentle air flutter for leaves, petals, feathers, bubbles
      if (p.flutter > 0) {
        p.x += Math.sin(p.t * p.flutterFreq + p.ph) * p.flutter * simDt;
      }
      p.x += p.vx * simDt;
      p.y += p.vy * simDt;
      p.rot += p.vrot * simDt;

      this._particles[wIdx++] = p;
    }
    this._particles.length = wIdx;

    return simDt;
  }

  // ─── Spawners ────────────────────────────────────────────────────────────

  spawnRipple(x, y, opts = {}) {
    const {
      rx = 46,
      ry = 15,
      dur = 0.85,
      color = '#ffffff',
      accent = '#7be6ff',
      lw = 2.6,
      doubleRing = true,
    } = opts;
    this._pushBounded(this._backFx, {
      kind: 'ripple',
      x, y, rx, ry,
      t: 0,
      dur: Math.max(0.12, dur),
      color, accent, lw, doubleRing,
    }, MAX_BACK_FX);
  }

  _spawnGlowFlare(x, y, rx, ry, color, dur = 0.42, alpha = 0.55) {
    this._pushBounded(this._backFx, {
      kind: 'flare',
      x, y, rx, ry,
      t: 0,
      dur: Math.max(0.1, dur),
      color,
      alpha,
    }, MAX_BACK_FX);
  }

  spawnWaterSplash(x, y, opts = {}) {
    const {
      scale = 1,
      tier = 1,
      color = '#7be6ff',
      foamColor = '#ffffff',
      droplets = 12,
      mist = true,
    } = opts;

    const rawSc = Math.max(0.35, scale) * (0.80 + Math.max(1, tier) * 0.16);
    const sc = Math.min(2.25, rawSc);
    const shade = _tintHex(color, 0.56, '#2b9cd8');

    // Back-layer double anime water ripple + underwater impact flare
    this.spawnRipple(x, y + 2, {
      rx: 42 * sc,
      ry: 14 * sc,
      dur: 0.78 + tier * 0.08,
      color: foamColor,
      accent: color,
      lw: 2.2 + Math.min(2.0, sc * 0.6),
      doubleRing: true,
    });
    this._spawnGlowFlare(x, y + 3, 38 * sc, 13 * sc, color, 0.36, 0.48);

    // Rising Sakuga anime water crown (dramatic sculpted plume, never eats the whole stage)
    this._pushBounded(this._transients, {
      kind: 'splashCrown',
      x, y,
      t: 0,
      delay: 0,
      dur: 0.54 + tier * 0.06,
      width: 56 * sc,
      height: 36 * sc,
      fill: foamColor,
      mid: color,
      shade,
      outline: INK,
      seed: this._nextSeed(),
    }, MAX_TRANSIENTS);

    // Gravity-arced anime teardrop droplets
    const dropCount = clamp(Math.round(droplets), 0, 26);
    for (let i = 0; i < dropCount; i++) {
      const ang = -Math.PI * 0.5 + _rnd(-1.05, 1.05);
      const spd = _rnd(115, 255) * Math.sqrt(sc);
      this._pushBounded(this._particles, {
        kind: 'droplet',
        x: x + _rnd(-10, 10) * sc,
        y: y - _rnd(2, 10) * sc,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        grav: 560,
        drag: 0.992,
        size: _rnd(2.6, 5.2) * Math.min(1.4, sc),
        color: i % 3 === 0 ? foamColor : color,
        accent: shade,
        rot: ang,
        vrot: 0,
        flutter: 0,
        flutterFreq: 0,
        ph: _rnd(TAU),
        t: 0,
        life: _rnd(0.45, 0.82),
        alpha: 0.96,
      }, MAX_PARTICLES);
    }

    // Lingering cel-shaded water spray mist puffs (tighter radius & softer alpha for readability)
    if (mist) {
      const mistN = Math.min(4, 2 + Math.floor(tier * 0.5));
      const mistSc = Math.min(1.65, sc);
      for (let i = 0; i < mistN; i++) {
        this._pushBounded(this._transients, {
          kind: 'smoke',
          x: x + _rnd(-20, 20) * mistSc,
          y: y - _rnd(2, 14) * mistSc,
          vx: _rnd(-28, 28) * mistSc,
          vy: _rnd(-36, -14) * mistSc,
          size: _rnd(7.5, 11.5) * mistSc,
          fill: foamColor,
          shade: color,
          rim: '#ffffff',
          lobes: 4,
          seed: this._nextSeed(),
          alpha: 0.52,
          t: 0,
          delay: i * 0.035,
          dur: _rnd(0.48, 0.72),
        }, MAX_TRANSIENTS);
      }
    }
  }

  spawnImpactBurst(x, y, opts = {}) {
    const {
      scale = 1,
      color = '#ffffff',
      shade = '#c2bdff',
      accent = '#ff5fa8',
      shards = 10,
      rings = 2,
      kanji = null,
      kanjiStyle = {},
      kanjiOffsetX = 0,
      kanjiOffsetY = -34,
      kanjiScale = 0.95,
      shake = 0,
      impactFrame = null,
    } = opts;

    const sc = Math.max(0.35, scale);

    // Back-layer luminous impact bloom
    this._spawnGlowFlare(x, y, 56 * sc, 44 * sc, accent, 0.34, 0.52);

    // Starburst impact animation
    this._pushBounded(this._transients, {
      kind: 'starburst',
      x, y,
      t: 0,
      delay: 0,
      dur: 0.38,
      radius: 48 * sc,
      spikes: 13 + (sc > 1.2 ? 4 : 0),
      rot: _rnd(TAU),
      coreColor: color,
      shadeColor: shade,
      accentColor: accent,
      inkColor: INK,
    }, MAX_TRANSIENTS);

    // Expanding anime impact shock rings
    const ringCount = clamp(Math.round(rings), 0, 4);
    for (let i = 0; i < ringCount; i++) {
      this._pushBounded(this._transients, {
        kind: 'shockRing',
        x, y,
        t: 0,
        delay: i * 0.055,
        dur: 0.42 + i * 0.1,
        rx: (52 + i * 24) * sc,
        ry: (24 + i * 11) * sc,
        rot: _rnd(-0.18, 0.18),
        color: i === 0 ? color : accent,
        accent: i === 0 ? accent : shade,
        lw: (4.4 - i * 0.9) * Math.min(1.4, sc),
      }, MAX_TRANSIENTS);
    }

    // Faceted anime impact shards + bright speed sparks
    if (shards > 0) {
      this.spawnParticles(x, y, {
        count: shards,
        kind: 'shard',
        color,
        accent: shade,
        speed: 220 * Math.sqrt(sc),
        spread: TAU,
        dir: -Math.PI * 0.5,
        grav: 360,
        size: 5.5 * Math.min(1.4, sc),
        life: 0.68,
      });
      this.spawnParticles(x, y, {
        count: Math.min(8, Math.ceil(shards * 0.6)),
        kind: 'spark',
        color: '#ffffff',
        accent,
        speed: 280 * Math.sqrt(sc),
        spread: TAU,
        dir: -Math.PI * 0.5,
        grav: 120,
        size: 4.2 * Math.min(1.3, sc),
        life: 0.42,
      });
    }

    if (kanji) {
      this.spawnKanji(kanji, x + kanjiOffsetX, y + kanjiOffsetY * sc, {
        scale: kanjiScale * sc,
        ...kanjiStyle,
      });
    }

    if (shake > 0) {
      this.addCameraShake(shake);
    }

    if (impactFrame) {
      if (typeof impactFrame === 'string') {
        this.triggerImpactFrame(0.12, impactFrame, 0.04);
      } else if (typeof impactFrame === 'object') {
        this.triggerImpactFrame(
          impactFrame.duration ?? 0.12,
          impactFrame.style ?? 'noir',
          impactFrame.hitStop ?? 0.04
        );
      } else {
        this.triggerImpactFrame(0.12, 'noir', 0.04);
      }
    }
  }

  spawnSlash(x, y, opts = {}) {
    const {
      radius = 100,
      angle = -0.4,
      sweep = 1.65,
      color = '#ff5fa8',
      midColor = null,
      edgeColor = '#5a4fd8',
      coreColor = '#ffffff',
      thickness = 20,
      dur = 0.38,
      sparks = 10,
      kanji = null,
      kanjiStyle = {},
    } = opts;

    this._pushBounded(this._transients, {
      kind: 'slash',
      x, y,
      radius, angle, sweep,
      thickness,
      coreColor,
      midColor: midColor || color,
      edgeColor,
      inkColor: INK,
      t: 0,
      delay: 0,
      dur: Math.max(0.14, dur),
    }, MAX_TRANSIENTS);

    if (sparks > 0) {
      this.spawnParticles(x, y, {
        count: sparks,
        kind: 'spark',
        color: coreColor,
        accent: color,
        speed: 260,
        spread: 0.95,
        dir: angle,
        grav: 110,
        size: 4.5,
        life: 0.42,
      });
    }

    if (kanji) {
      this.spawnKanji(kanji, x, y - 32, {
        scale: 0.85,
        fill: INK,
        fillEnd: color,
        ...kanjiStyle,
      });
    }
  }

  spawnLightning(x0, y0, x1, y1, opts = {}) {
    const {
      color = '#42f5ff',
      coreColor = '#ffffff',
      branches = 2,
      width = 3.8,
      dur = 0.42,
      depth = 3,
      jagged = 0.24,
      splashAtEnd = false,
    } = opts;

    this._pushBounded(this._transients, {
      kind: 'lightning',
      x0, y0, x1, y1,
      glowColor: color,
      coreColor,
      branches,
      width,
      depth,
      jagged,
      seed: this._nextSeed(),
      t: 0,
      delay: 0,
      dur: Math.max(0.14, dur),
    }, MAX_TRANSIENTS);

    // Electric discharge glow flare & crackle sparks at strike target
    this._spawnGlowFlare(x1, y1, 44, 22, color, dur * 0.85, 0.62);
    this.spawnParticles(x1, y1, {
      count: 10,
      kind: 'spark',
      color: coreColor,
      accent: color,
      speed: 230,
      spread: Math.PI * 1.3,
      dir: -Math.PI * 0.5,
      grav: 240,
      size: 4.4,
      life: 0.42,
    });

    if (splashAtEnd) {
      this.spawnWaterSplash(x1, y1, {
        scale: 0.88,
        tier: 2,
        color,
        foamColor: coreColor,
        droplets: 9,
        mist: true,
      });
    }
  }

  spawnSmokePuff(x, y, opts = {}) {
    const {
      count = 4,
      size = 16,
      vx = 0,
      vy = -35,
      spread = 24,
      fill = '#ffffff',
      shade = '#c2bdff',
      rim = '#ffffff',
      life = 0.85,
    } = opts;

    const n = clamp(Math.round(count), 1, 10);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + _rnd(-0.4, 0.4);
      const d = _rnd(0.15, 1) * spread;
      this._pushBounded(this._transients, {
        kind: 'smoke',
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d * 0.6,
        vx: vx + Math.cos(a) * _rnd(12, 34),
        vy: vy + Math.sin(a) * _rnd(6, 20) - _rnd(0, 14),
        size: size * _rnd(0.72, 1.24),
        fill,
        shade,
        rim,
        lobes: 4 + (i % 3),
        seed: this._nextSeed(),
        alpha: 0.96,
        t: 0,
        delay: i * 0.025,
        dur: life * _rnd(0.78, 1.15),
      }, MAX_TRANSIENTS);
    }
  }

  spawnKira(x, y, opts = {}) {
    const {
      count = 4,
      radius = 11,
      color = '#fff7c2',
      accent = '#ff5fa8',
      spread = 26,
      life = 0.6,
    } = opts;

    const n = clamp(Math.round(count), 1, 12);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + _rnd(-0.5, 0.5);
      const d = i === 0 ? _rnd(0, spread * 0.25) : _rnd(0.35, 1) * spread;
      this._pushBounded(this._transients, {
        kind: 'kira',
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d,
        radius: radius * _rnd(0.68, 1.25),
        color,
        accent,
        t: 0,
        delay: i * 0.055,
        dur: life * _rnd(0.82, 1.18),
      }, MAX_TRANSIENTS);
    }
  }

  spawnParticles(x, y, opts = {}) {
    const {
      count = 12,
      kind = 'spark',
      color = '#ffd84d',
      accent = '#ff5fa8',
      speed = 160,
      spread = TAU,
      dir = -Math.PI / 2,
      grav = 220,
      size = 6,
      life = 0.8,
      drag = null,
    } = opts;

    const n = clamp(Math.round(count), 1, 48);
    // Tuned natural physics defaults per particle kind
    const isFloaty = kind === 'leaf' || kind === 'petal' || kind === 'feather' || kind === 'bubble';
    const isRising = kind === 'bubble' || kind === 'ember' || kind === 'heart' || kind === 'rune';
    const effDrag = drag ?? (isFloaty ? 0.955 : kind === 'spark' ? 0.94 : 0.982);
    const effGrav = isRising && grav === 220 ? (kind === 'bubble' ? -95 : -75) : (isFloaty && grav === 220 ? 52 : grav);

    for (let i = 0; i < n; i++) {
      const a = dir + (Math.random() - 0.5) * spread;
      const spd = speed * _rnd(0.45, 1.18);
      this._pushBounded(this._particles, {
        kind,
        x: x + _rnd(-4, 4),
        y: y + _rnd(-4, 4),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        grav: effGrav,
        drag: effDrag,
        size: size * _rnd(0.68, 1.32),
        color,
        accent,
        rot: _rnd(TAU),
        vrot: _rnd(-6.5, 6.5),
        flutter: isFloaty ? _rnd(24, 58) : kind === 'ember' ? 18 : 0,
        flutterFreq: _rnd(4.5, 8.5),
        ph: _rnd(TAU),
        t: 0,
        life: Math.max(0.15, life * _rnd(0.72, 1.18)),
        alpha: 1,
      }, MAX_PARTICLES);
    }
  }

  spawnKanji(wordKey, x, y, opts = {}) {
    if (!_getWord(wordKey)) return;
    const {
      scale = 1,
      rot = -0.14,
      fill = INK,
      fillEnd = '#ff3377',
      outline = '#ffffff',
      outerOutline = INK,
      halftone = false,
      life = 0.95,
    } = opts;

    this._pushBounded(this._transients, {
      kind: 'kanji',
      wordKey: String(wordKey).toLowerCase(),
      x, y,
      scale,
      rot,
      fill,
      fillEnd,
      outline,
      outerOutline,
      halftone,
      sx: 0.16,
      sv: 6.5,
      t: 0,
      delay: 0,
      dur: Math.max(0.25, life),
    }, MAX_TRANSIENTS);
  }

  // ─── Render Passes ───────────────────────────────────────────────────────

  /**
   * Draws back-layer stage effects (anime water ripples, underwater & impact glow flares).
   */
  drawBack(g, W, H) {
    if (!this._backFx.length) return;
    g.save();
    for (let i = 0; i < this._backFx.length; i++) {
      const fx = this._backFx[i];
      const k = clamp(fx.t / fx.dur, 0, 1);

      if (fx.kind === 'ripple') {
        drawAnimeRipple(g, fx.x, fx.y, fx.rx, fx.ry, k, {
          color: fx.color,
          accent: fx.accent,
          lw: fx.lw,
          doubleRing: fx.doubleRing,
        });
      } else if (fx.kind === 'flare') {
        const env = Math.sin(k * Math.PI);
        const rx = fx.rx * (0.65 + easeOutCubic(k) * 0.65);
        const ry = fx.ry * (0.65 + easeOutCubic(k) * 0.65);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.translate(fx.x, fx.y);
        g.scale(1, Math.max(0.15, ry / Math.max(1, rx)));
        const rg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
        rg.addColorStop(0, '#ffffff');
        rg.addColorStop(0.38, fx.color);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        g.globalAlpha = fx.alpha * env;
        g.fillStyle = rg;
        g.beginPath();
        g.arc(0, 0, rx, 0, TAU);
        g.fill();
        g.restore();
      }
    }
    g.restore();
  }

  /**
   * Draws front-layer stage effects (splash crowns, cel smoke puffs, starbursts, slashes,
   * fractal lightning, crafted anime particles, kira glints, calligraphy kanji stamps,
   * and strictly stage-confined Sakuga Impact Frames).
   */
  drawMid(g) {
    // 1. Splash crowns & cel smoke puffs (sit BEHIND leaping fish so hero catches stay crystal clear!)
    for (let i = 0; i < this._transients.length; i++) {
      const tr = this._transients[i];
      if (tr.delay > 0) continue;
      const k = clamp(tr.t / tr.dur, 0, 1);

      if (tr.kind === 'splashCrown') {
        drawAnimeSplashCrown(g, tr.x, tr.y, k, {
          width: tr.width,
          height: tr.height,
          fill: tr.fill,
          mid: tr.mid,
          shade: tr.shade,
          outline: tr.outline,
          seed: tr.seed,
        });
      } else if (tr.kind === 'smoke') {
        const grow = easeOutBack(clamp(tr.t / 0.2, 0, 1));
        const die = 1 - easeInCubic(clamp((k - 0.52) / 0.48, 0, 1));
        const r = tr.size * grow * die;
        if (r > 0.9) {
          const move = easeOutCubic(k);
          const px = tr.x + tr.vx * move * tr.dur;
          const py = tr.y + tr.vy * move * tr.dur;
          drawCelCloud(g, px, py, r, {
            fill: tr.fill,
            shade: tr.shade,
            rim: tr.rim,
            outline: INK,
            lw: Math.max(1.2, 2.0 * die),
            lobes: tr.lobes,
            seed: tr.seed,
            alpha: tr.alpha * die,
          });
        }
      }
    }
  }

  drawFront(g, W, H, opts = {}) {
    if (!opts?.skipMid) this.drawMid(g);

    // 2. Impact shock rings, starbursts, anime slashes & fractal lightning
    for (let i = 0; i < this._transients.length; i++) {
      const tr = this._transients[i];
      if (tr.delay > 0) continue;
      const k = clamp(tr.t / tr.dur, 0, 1);

      if (tr.kind === 'shockRing') {
        const exp = 0.26 + easeOutCubic(k) * 0.9;
        const fade = 1 - easeInCubic(k);
        const lw = Math.max(0.6, tr.lw * (1 - k * 0.78));
        g.save();
        g.translate(tr.x, tr.y);
        g.rotate(tr.rot);
        g.globalAlpha = fade;
        g.strokeStyle = INK;
        g.lineWidth = lw + 2.4;
        g.beginPath();
        g.ellipse(0, 0, tr.rx * exp, tr.ry * exp, 0, 0, TAU);
        g.stroke();
        g.strokeStyle = tr.color;
        g.lineWidth = lw;
        g.stroke();
        g.strokeStyle = tr.accent;
        g.lineWidth = Math.max(0.6, lw * 0.45);
        g.beginPath();
        g.ellipse(0, 0, tr.rx * exp * 0.92, tr.ry * exp * 0.92, 0, 0.2, Math.PI - 0.2);
        g.stroke();
        g.restore();
      } else if (tr.kind === 'starburst') {
        drawStarburst(g, tr.x, tr.y, {
          radius: tr.radius,
          spikes: tr.spikes,
          rot: tr.rot,
          progress: k,
          coreColor: tr.coreColor,
          shadeColor: tr.shadeColor,
          accentColor: tr.accentColor,
          inkColor: tr.inkColor,
        });
      } else if (tr.kind === 'slash') {
        drawAnimeSlash(g, tr.x, tr.y, {
          radius: tr.radius,
          angle: tr.angle,
          sweep: tr.sweep,
          thickness: tr.thickness,
          progress: k,
          coreColor: tr.coreColor,
          midColor: tr.midColor,
          edgeColor: tr.edgeColor,
          inkColor: tr.inkColor,
        });
      } else if (tr.kind === 'lightning') {
        // Step fractal seed at ~14fps ("on-twos" anime electric crackle)
        const crackleSeed = tr.seed + Math.floor(tr.t * 14) * 31;
        const flicker = k < 0.72 ? (0.85 + 0.15 * Math.sin(tr.t * 55)) : 1 - (k - 0.72) / 0.28;
        drawFractalLightning(g, tr.x0, tr.y0, tr.x1, tr.y1, {
          seed: crackleSeed,
          depth: tr.depth,
          jagged: tr.jagged,
          branches: tr.branches,
          coreColor: tr.coreColor,
          glowColor: tr.glowColor,
          width: tr.width * (1 - k * 0.45),
          alpha: clamp(flicker, 0, 1),
        });
      }
    }

    // 3. Crafted anime particles (sparks, droplets, petals, leaves, coins, runes, shards, etc.)
    for (let i = 0; i < this._particles.length; i++) {
      _drawParticle(g, this._particles[i]);
    }

    // 4. Four-point Kira glints & Japanese calligraphy SFX Kanji stamps (top crisp layer)
    for (let i = 0; i < this._transients.length; i++) {
      const tr = this._transients[i];
      if (tr.delay > 0) continue;
      const k = clamp(tr.t / tr.dur, 0, 1);

      if (tr.kind === 'kira') {
        _drawKiraGlint(g, tr.x, tr.y, tr.radius, k, tr.t, tr.color, tr.accent);
      } else if (tr.kind === 'kanji') {
        const snapOut = 1 - easeInCubic(clamp((k - 0.84) / 0.16, 0, 1));
        const curScale = Math.max(0.01, tr.scale * tr.sx * snapOut);
        // Subtle Sakuga high-energy vibration tremor while stamp holds on screen
        const vib = (1 - k * 0.7) * 1.15;
        const jx = Math.sin(tr.t * 37) * vib;
        const jy = Math.cos(tr.t * 31) * vib;
        const jRot = tr.rot + Math.sin(tr.t * 7.5) * 0.032;
        drawKanjiStamp(g, tr.wordKey, tr.x + jx, tr.y + jy, {
          scale: curScale,
          rot: jRot,
          fill: tr.fill,
          fillEnd: tr.fillEnd,
          outline: tr.outline,
          outerOutline: tr.outerOutline,
          halftone: tr.halftone,
          alpha: snapOut,
        });
      }
    }

    // 5. High-contrast stage-confined Sakuga Impact Frame
    if (this.impactFrame) {
      _drawImpactFrameOverlay(g, W, H, this.impactFrame);
    }
  }
}
