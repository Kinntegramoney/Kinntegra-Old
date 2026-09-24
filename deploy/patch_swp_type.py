#!/usr/bin/env python3
"""Bug fix: SWP Type entry missing on tradelog view-details for SWP registrations.
Adds a `getSwpTypeLabel()` helper and a 'SWP Type' display field next to
'Transaction Type' in trade-details view and trade-details-modal template."""
from pathlib import Path

def patch_ts(path):
    p = Path(path)
    raw = p.read_bytes()
    eol = "\r\n" if b"\r\n" in raw else "\n"
    text = raw.decode("utf-8")
    if "getSwpTypeLabel" in text:
        print(f"SKIP TS[{p.name}]: already patched"); return True
    old = "  onResendEmail() {"
    new = ("  // SWP-TYPE-FIX-2026-02: readable label for SWP variant shown on trade-details.\r\n"
           "  getSwpTypeLabel(): string {\r\n"
           "    switch ((this.subtransactiontype || '').toString().toUpperCase()) {\r\n"
           "      case 'FSWP': return 'Flexi SWP';\r\n"
           "      case 'ASWP': return 'Advance SWP';\r\n"
           "      case 'SWP':  return 'SWP';\r\n"
           "      default:     return '';\r\n"
           "    }\r\n"
           "  }\r\n"
           "\r\n"
           "  onResendEmail() {").replace("\r\n", eol)
    if old.replace("\n", eol) not in text:
        print(f"FAIL TS[{p.name}]: onResendEmail anchor not found"); return False
    text = text.replace(old.replace("\n", eol), new, 1)
    p.write_bytes(text.encode("utf-8"))
    print(f"OK TS[{p.name}]: added getSwpTypeLabel()")
    return True


def patch_html(path):
    p = Path(path)
    raw = p.read_bytes()
    eol = "\r\n" if b"\r\n" in raw else "\n"
    text = raw.decode("utf-8")
    if "swp-type-block" in text:
        print(f"SKIP HTML[{p.name}]: already patched"); return True
    # Detect representative Transaction Type block pattern; insert SWP Type block right after it.
    # Two indentation variants exist across files/blocks.
    ins_snippet_60 = ("                                                            </div>\r\n"
                      "                                                        </div>\r\n"
                      "                                                        <div class=\"col-xl-4 col-sm-4\" *ngIf=\"getSwpTypeLabel()\" data-testid=\"swp-type-block\">\r\n"
                      "                                                            <div class=\"form-group mb-3 mb-sm-0\">\r\n"
                      "                                                                <label>SWP Type</label>\r\n"
                      "                                                                <span class=\"form-control-plaintext font-bold text-capitalize\" data-testid=\"swp-type-value\">\r\n"
                      "                                                                    {{getSwpTypeLabel()}}\r\n"
                      "                                                                </span>\r\n"
                      "                                                            </div>\r\n"
                      "                                                        </div>\r\n")
    orig_60 = ("                                                            </div>\r\n"
               "                                                        </div>\r\n").replace("\r\n", eol)
    ins_60 = ins_snippet_60.replace("\r\n", eol)

    # We want to match "TransactionPlanName}}\n</span></div></div>" then insert. Regex-free approach:
    # Find each occurrence where `TransactionPlanName}}` is followed by the closing spans/divs pattern.
    marker = "{{clientTransactionDetails.TransactionPlanName}}"
    idx = 0
    count = 0
    while True:
        i = text.find(marker, idx)
        if i < 0:
            break
        # From i, find the second "</div>" that closes the col-xl-*
        # Pattern after marker: whitespace, '</span>', whitespace, '</div>', whitespace, '</div>'
        end = text.find("</div>", i)
        end2 = text.find("</div>", end + 6) if end >= 0 else -1
        if end2 < 0:
            idx = i + 1; continue
        # Determine indent of the outer "</div>" (col-xl-*) by scanning back from end2 to last newline
        line_start = text.rfind("\n", 0, end2)
        indent = text[line_start+1:end2]
        # Build insertion aligned to that indent
        pad = indent.replace("</div>", "")
        # inner_pad is one level deeper (4 more spaces)
        insertion = (
            eol + f"{pad}<div class=\"col-xl-4 col-sm-4\" *ngIf=\"getSwpTypeLabel()\" data-testid=\"swp-type-block\">"
            + eol + f"{pad}    <div class=\"form-group mb-3 mb-sm-0\">"
            + eol + f"{pad}        <label>SWP Type</label>"
            + eol + f"{pad}        <span class=\"form-control-plaintext font-bold text-capitalize\" data-testid=\"swp-type-value\">"
            + eol + f"{pad}            {{{{getSwpTypeLabel()}}}}"
            + eol + f"{pad}        </span>"
            + eol + f"{pad}    </div>"
            + eol + f"{pad}</div>"
        )
        insert_at = end2 + len("</div>")
        text = text[:insert_at] + insertion + text[insert_at:]
        count += 1
        idx = insert_at + len(insertion)
    if count == 0:
        print(f"FAIL HTML[{p.name}]: no TransactionPlanName blocks found"); return False
    p.write_bytes(text.encode("utf-8"))
    print(f"OK HTML[{p.name}]: inserted SWP Type block after {count} Transaction Type spans")
    return True


ok = True
ok &= patch_ts("/app/kinntegra-webapp/src/app/views/trade-details/trade-details.component.ts")
ok &= patch_ts("/app/kinntegra-webapp/src/app/templates/trade-details-modal/trade-details-modal.component.ts")
ok &= patch_html("/app/kinntegra-webapp/src/app/views/trade-details/trade-details.component.html")
ok &= patch_html("/app/kinntegra-webapp/src/app/templates/trade-details-modal/trade-details-modal.component.html")
raise SystemExit(0 if ok else 1)
