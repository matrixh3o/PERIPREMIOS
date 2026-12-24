"""Contornos originales de Peri Duelo. Fuente ya compilada en src/fonts.
Para modificarla, instala fonttools y ejecuta python scripts/lettering.py.
"""
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.svgLib.path import parse_path

# Dibujo en coordenadas de pantalla, línea de base en 720.
letters = {
'A': 'M118 740 Q-135 441 256 36 L253 -29 Q403 42 479 422 L555 468 L519 486 Q543 616 628 737 Q460 692 373 480 Q226 466 149 402 Q97 520 118 740 Z M178 338 Q252 379 342 375 L282 139 Q237 209 178 338Z',
'B': 'M20 -15 Q591 82 406 311 Q823 575 64 740 L94 664 Q239 377 20 -15 Z M213 145 Q264 227 274 338 Q513 219 213 145 Z M279 417 Q270 542 215 607 Q613 511 348 376 Z',
'C': 'M551 26 L483 119 Q157 159 164 364 Q164 524 453 652 L503 720 Q13 687 5 398 Q-4 164 345 43 L406 -8 L419 36 Z',
'D': 'M-20 65 L79 39 Q359 -64 525 171 Q742 509 200 736 L98 705 Q167 396 75 130 Z M200 135 Q291 306 264 576 Q579 318 200 135 Z',
'E': 'M5 75 L86 -9 Q275 56 564 54 L472 166 Q293 170 180 134 L171 317 Q231 334 411 298 L342 412 L194 417 Q234 557 473 650 L494 725 Q28 692 36 349 L48 129 Z',
'F': 'M0 101 L82 8 Q348 46 581 25 L499 146 L242 148 L182 309 L419 290 L339 404 L174 418 Q152 594 321 733 Q49 690 28 458 L0 410 L35 387 Q46 217 114 124 Z',
'G': 'M500 4 L464 100 Q155 147 152 395 Q151 583 337 623 Q548 601 464 466 L289 430 L235 358 Q407 384 594 339 L568 407 Q742 684 283 735 L210 703 L177 735 L157 681 Q-99 542 43 263 Q156 49 417 32 Z',
'H': 'M24 -28 Q208 168 180 438 L356 367 Q390 135 570 56 Q470 385 579 608 L502 740 Q370 653 349 450 L155 559 L135 684 L48 749 L40 620 L0 591 L46 537 Q97 323 0 84 Z',
'I': 'M-6 0 Q195 33 209 354 Q213 583 35 745 L8 654 Q114 390 -6 0 Z',
'J': 'M281 -14 Q611 144 493 498 Q395 768 23 700 L-14 601 Q397 531 312 99 Z',
'K': 'M200 -8 Q81 284 147 425 Q240 218 510 139 L467 267 Q315 305 255 401 Q470 419 564 694 L437 720 Q339 497 198 505 L251 667 L99 742 Q-121 278 200 -8 Z',
'L': 'M11 -14 Q264 133 210 503 L183 592 Q355 667 539 587 L484 702 Q-9 799 22 539 L59 465 Q117 224 11 -14 Z',
'M': 'M63 747 Q-127 12 180 21 Q261 19 351 158 Q646 -192 710 298 Q737 556 572 739 Q633 -35 323 366 Q181 33 139 346 L183 688 Z',
'N': 'M-8 6 Q181 62 278 242 L433 487 Q503 297 414 47 L492 0 Q715 327 508 736 L424 700 Q257 330 169 245 Q240 524 21 729 L55 634 Q167 339 -8 6 Z',
'O': 'M230 6 Q598 55 613 367 Q628 617 360 742 L332 699 L263 739 Q-158 508 92 141 L197 64 L140 207 Q47 477 315 629 Q621 355 247 117 Z',
'P': 'M2 2 L118 78 Q532 -118 557 205 Q588 399 212 512 L154 727 L72 682 Q132 293 2 2 Z M175 162 Q232 302 224 412 Q575 114 175 162 Z',
'Q': 'M229 -4 Q770 128 500 550 L605 731 L411 634 Q260 778 75 586 Q-106 358 144 92 L157 220 Q51 451 308 592 L225 403 L352 447 L412 486 Q579 242 242 110 Z',
'R': 'M18 -13 L118 58 Q765 7 380 412 Q468 599 653 739 Q445 720 272 475 L196 498 Q185 623 -2 738 Q166 427 18 -13 Z M189 147 Q247 301 218 406 Q551 132 189 147 Z',
'S': 'M581 139 L534 237 Q280 35 135 258 Q99 315 300 329 Q580 352 507 552 Q465 664 169 731 L205 617 Q549 475 201 455 Q-101 447 54 181 Q221 -121 581 139 Z',
'T': 'M0 0 Q318 58 626 18 L575 152 L380 140 Q482 556 185 731 L149 657 Q334 432 229 135 L65 118 Z',
'U': 'M122 26 L174 69 Q52 554 417 590 Q333 279 520 5 L580 87 Q470 375 610 666 L484 638 L435 715 Q-223 690 122 26 Z',
'V': 'M-4 -7 Q210 80 269 482 Q371 113 594 5 L578 143 Q407 316 271 748 L190 675 Q139 258 -4 -7 Z',
'W': 'M2 26 L85 2 Q99 408 268 511 Q180 192 453 -25 L497 51 Q363 241 456 487 Q624 327 716 48 L785 21 Q745 359 509 598 L593 676 L462 731 L363 610 L231 691 Q-2 565 2 26 Z',
'X': 'M-9 22 Q141 23 291 239 Q358 81 602 4 L579 112 Q421 178 361 352 Q472 571 615 716 L480 674 L291 467 Q166 571 -2 729 L24 616 L213 347 Q154 169 -9 22 Z',
'Y': 'M-1 12 Q88 344 320 326 Q472 306 549 146 L592 211 Q520 436 366 449 Q194 554 255 740 Q45 668 227 425 Q29 379 -1 12 Z',
'Z': 'M-2 41 Q289 86 556 -5 Q493 264 170 576 Q346 551 579 638 L554 723 Q261 642 12 736 L29 615 L351 170 Q140 209 -2 41 Z'
}
accented = {'Á':'A', 'É':'E', 'Í':'I', 'Ó':'O', 'Ú':'U', 'Ñ':'N', 'Ü':'U'}
fb = FontBuilder(1000, isTTF=False)
order = ['.notdef','space'] + list(letters) + list(accented)
fb.setupGlyphOrder(order)
cmap = {32:'space'}
metrics = {}
outlines = {}
for name in order:
    path = letters.get(accented.get(name,name),'')
    if name in accented:
        if name == 'Ñ':
            path += ' M110 -85 Q165 -243 316 -176 Q405 -136 491 -211 Q460 -61 321 -96 Q202 -134 110 -85 Z'
        elif name == 'Ü':
            path += ' M130 -132 l70 -70 l65 70 l-65 70 Z M360 -132 l70 -70 l65 70 l-65 70 Z'
        else:
            x = 25 if name == 'Í' else 212
            path += f' M{x} -60 l89 -150 h131 l-161 150 Z'
    if path:
        cmap[ord(name)] = cmap[ord(name.lower())] = name
        bounds = BoundsPen(None)
        parse_path(path,bounds)
        left,_,right,_ = bounds.bounds
        width = round(right-left)+78
    else:
        width,left = 285,0
    pen = T2CharStringPen(width,None)
    if path:
        parse_path(path, TransformPen(pen,(1,0,0,-1,39-left,720)))
    outlines[name] = pen.getCharString()
    metrics[name] = (width,39 if path else 0)
fb.setupCharacterMap(cmap)
fb.setupHorizontalMetrics(metrics)
fb.setupHorizontalHeader(ascent=950,descent=-110)
fb.setupNameTable(dict(familyName='Peri Duelo',styleName='Regular',
    uniqueFontIdentifier='PeriDuelo-1',fullName='Peri Duelo',psName='PeriDuelo'))
fb.setupOS2(sTypoAscender=950,sTypoDescender=-110,usWinAscent=950,usWinDescent=110)
fb.setupPost()
fb.setupCFF('PeriDuelo',dict(FullName='Peri Duelo',FamilyName='Peri Duelo',Weight='Regular'),outlines,{})
fb.save(Path(__file__).resolve().parents[1]/'src/fonts/peri-duelo.otf')
