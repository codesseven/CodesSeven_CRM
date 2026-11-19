describe('Quotation & Invoice Calculation Engine', () => {
  function calculateQuoteTotals(items: Array<{ quantity: number; unitPrice: number }>, discountAmount = 0, isInterState = false, taxRate = 18) {
    let subtotal = 0;
    items.forEach((it) => {
      subtotal += it.quantity * it.unitPrice;
    });

    const discount = Math.min(subtotal, Math.max(0, discountAmount));
    const taxableValue = Math.max(0, subtotal - discount);
    const totalTax = (taxableValue * taxRate) / 100;

    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    if (isInterState) {
      igst = totalTax;
    } else {
      cgst = totalTax / 2;
      sgst = totalTax / 2;
    }

    const totalAmount = Math.round((taxableValue + totalTax) * 100) / 100;

    return {
      subtotal,
      discount,
      taxableValue,
      cgst,
      sgst,
      igst,
      totalAmount,
    };
  }

  test('should accurately calculate Intra-State GST (9% CGST + 9% SGST)', () => {
    const items = [
      { quantity: 1, unitPrice: 50000 },
      { quantity: 2, unitPrice: 10000 },
    ];
    const calc = calculateQuoteTotals(items, 5000, false, 18);

    expect(calc.subtotal).toBe(70000);
    expect(calc.discount).toBe(5000);
    expect(calc.taxableValue).toBe(65000);
    expect(calc.cgst).toBe(5850);
    expect(calc.sgst).toBe(5850);
    expect(calc.igst).toBe(0);
    expect(calc.totalAmount).toBe(76700);
  });

  test('should accurately calculate Inter-State GST (18% IGST)', () => {
    const items = [{ quantity: 1, unitPrice: 100000 }];
    const calc = calculateQuoteTotals(items, 0, true, 18);

    expect(calc.subtotal).toBe(100000);
    expect(calc.taxableValue).toBe(100000);
    expect(calc.cgst).toBe(0);
    expect(calc.sgst).toBe(0);
    expect(calc.igst).toBe(18000);
    expect(calc.totalAmount).toBe(118000);
  });
});
