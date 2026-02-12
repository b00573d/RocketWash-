import {
  calculateCarWashMetrics,
  generateHypotheses,
  generateSolutions,
  generateDialogue,
  type CarWashData,
} from "../client/src/lib/calculations";

describe("Car Wash Expert System - Calculations", () => {
  // Test data: The scenario from the prompt
  const testData: CarWashData = {
    carWashName: "Тест",
    numberOfPosts: 3,
    workingHours: "12",
    ordersPerMonthPerPost: 210,
    monthlyRevenue: 300000,
    avgCheck: 2500,
    targetMonthlyRevenue: 500000,
    workPattern: "queue-only",
    onlineBookingChannels: [],
    staffStability: "turnover",
    motivationType: "percent-only",
    motivationPercent: 25,
    isRented: true,
    hasDiscounts: false,
    discountPercent: 0,
    yandexRating: 4.5,
  };

  describe("calculateMetrics", () => {
    it("should calculate correct norms for 12-hour mode", () => {
      const results = calculateCarWashMetrics(testData);

      // 12-hour mode: norm = 10 machines/day
      expect(results.normMachinesPerDay).toBe(10);
      expect(results.peakLoad).toBe(100);
      expect(results.minimumLoad).toBe(50);
    });

    it("should calculate correct norms for 24-hour mode", () => {
      const data24h = { ...testData, workingHours: "24" as const };
      const results = calculateCarWashMetrics(data24h);

      // 24-hour mode: norm = 13 machines/day
      expect(results.normMachinesPerDay).toBe(13);
      expect(results.peakLoad).toBe(100);
      expect(results.minimumLoad).toBe(50);
    });

    it("should calculate target metrics correctly", () => {
      const results = calculateCarWashMetrics(testData);

      expect(results.targetAvgCheck).toBe(2500);
      expect(results.targetMonthlyRevenue).toBe(500000);
      expect(results.baselineRevenue).toBe(750000); // 30 * 10 * 2500 (washing days per month)
    });

    it("should calculate deviations correctly", () => {
      const results = calculateCarWashMetrics(testData);

      // Check deviation = (2500 - 2500) / 2500 * 100 = 0% (avgCheck is now internal)
      expect(results.checkDeviation).toBeCloseTo(0, 0);

      // Revenue deviation = (300000 - 500000) / 500000 * 100 = -40%
      // Both monthlyRevenue and targetMonthlyRevenue are now total revenues for all posts
      expect(results.revenueDeviation).toBeCloseTo(-40, 0);

      // Post load = 7 / 10 * 100 = 70%
      expect(results.postLoad).toBeCloseTo(70, 0);
    });

    it("should identify stagnation mode correctly", () => {
      // Test stagnation mode: revenue between 300k and 500k
      const stagnationData = { ...testData, monthlyRevenue: 400000 };
      const results = calculateCarWashMetrics(stagnationData);
      // 400000 is between 300k and 500k, so it's stagnation
      expect(results.profitabilityMode).toBe("stagnation");
    });

    it("should identify profitable mode correctly", () => {
      const profitableData = { ...testData, monthlyRevenue: 550000 };
      const results = calculateCarWashMetrics(profitableData);
      expect(results.profitabilityMode).toBe("profitable");
    });

    it("should identify unprofitable mode correctly", () => {
      const unprofitableData = { ...testData, monthlyRevenue: 200000 };
      const results = calculateCarWashMetrics(unprofitableData);
      expect(results.profitabilityMode).toBe("unprofitable");
    });

    it("should calculate losses from downtime correctly", () => {
      const results = calculateCarWashMetrics(testData);
      // Norm = 10 machines/day * 30 days = 300 orders/month
      // Actual = 210 orders/month
      // Downtime = 300 - 210 = 90 orders
      // 90 * 2500 = 225000
      expect(results.lossesFromDowntime).toBe(225000);
    });

    it("should calculate losses from discounts correctly", () => {
      const discountData = { ...testData, hasDiscounts: true, discountPercent: 10 };
      const results = calculateCarWashMetrics(discountData);
      // 10% of 300000 = 30000
      expect(results.lossesFromDiscounts).toBe(30000);
    });
  });

  describe("generateHypotheses", () => {

    it("should generate hypothesis for underload", () => {
      const results = calculateCarWashMetrics(testData);
      const hypotheses = generateHypotheses(testData, results);

      const underloadHyp = hypotheses.find((h) => h.id === "underload");
      expect(underloadHyp).toBeDefined();
      expect(underloadHyp?.title).toBe("Недозагрузка поста");
      expect(underloadHyp?.causes.length).toBeGreaterThan(0);
    });

    it("should generate hypothesis for queue-only mode", () => {
      const results = calculateCarWashMetrics(testData);
      const hypotheses = generateHypotheses(testData, results);

      const queueHyp = hypotheses.find((h) => h.id === "queue-only-risk");
      expect(queueHyp).toBeDefined();
      expect(queueHyp?.title).toBe("Риск живой очереди");
    });

    it("should generate hypothesis for staff turnover", () => {
      const results = calculateCarWashMetrics(testData);
      const hypotheses = generateHypotheses(testData, results);

      const staffHyp = hypotheses.find((h) => h.id === "staff-turnover");
      expect(staffHyp).toBeDefined();
      expect(staffHyp?.title).toBe("Текучка персонала");
    });

    it("should generate hypothesis for underload", () => {
      const results = calculateCarWashMetrics(testData);
      const hypotheses = generateHypotheses(testData, results);

      const underloadHyp = hypotheses.find((h) => h.id === "underload");
      expect(underloadHyp).toBeDefined();
    });

    it("should generate hypothesis for discounts problem", () => {
      const discountData = { ...testData, hasDiscounts: true, discountPercent: 15 };
      const results = calculateCarWashMetrics(discountData);
      const hypotheses = generateHypotheses(discountData, results);

      const discountHyp = hypotheses.find((h) => h.id === "discounts-problem");
      expect(discountHyp).toBeDefined();
      expect(discountHyp?.title).toBe("Скидки вместо баллов");
    });

    it("should generate hypothesis for simple percent motivation", () => {
      const results = calculateCarWashMetrics(testData);
      const hypotheses = generateHypotheses(testData, results);

      const percentHyp = hypotheses.find((h) => h.id === "simple-percent");
      expect(percentHyp).toBeDefined();
      expect(percentHyp?.title).toBe("Стандартный процент на все услуги");
    });

    it("should sort hypotheses by priority", () => {
      const results = calculateCarWashMetrics(testData);
      const hypotheses = generateHypotheses(testData, results);

      for (let i = 0; i < hypotheses.length - 1; i++) {
        expect(hypotheses[i].priority).toBeLessThanOrEqual(hypotheses[i + 1].priority);
      }
    });
  });

  describe("generateSolutions", () => {
    it("should generate solutions for low average check hypothesis", () => {
      const results = calculateCarWashMetrics(testData);
      const hypotheses = generateHypotheses(testData, results);
      const lowCheckHyp = hypotheses.find((h) => h.id === "low-avg-check");

      if (lowCheckHyp) {
        const solutions = generateSolutions(testData, results, lowCheckHyp);
        expect(solutions.length).toBeGreaterThan(0);
        expect(solutions[0].monthlyEffect).toBeGreaterThan(0);
        expect(solutions[0].investmentOneTime).toBeGreaterThanOrEqual(0);
      }
    });

    it("should generate solutions for underload hypothesis", () => {
      const results = calculateCarWashMetrics(testData);
      const hypotheses = generateHypotheses(testData, results);
      const underloadHyp = hypotheses.find((h) => h.id === "underload");

      if (underloadHyp) {
        const solutions = generateSolutions(testData, results, underloadHyp);
        expect(solutions.length).toBeGreaterThan(0);
        expect(solutions[0].monthlyEffect).toBeGreaterThan(0);
      }
    });

    it("should generate solutions for discounts hypothesis", () => {
      const discountData = { ...testData, hasDiscounts: true, discountPercent: 15 };
      const results = calculateCarWashMetrics(discountData);
      const hypotheses = generateHypotheses(discountData, results);
      const discountHyp = hypotheses.find((h) => h.id === "discounts-problem");

      if (discountHyp) {
        const solutions = generateSolutions(discountData, results, discountHyp);
        expect(solutions.length).toBeGreaterThan(0);
        expect(solutions[0].monthlyEffect).toBeGreaterThan(0);
      }
    });
  });

  describe("generateDialogue", () => {
    it("should generate dialogue for hypothesis", () => {
      const results = calculateCarWashMetrics(testData);
      const hypotheses = generateHypotheses(testData, results);
      const primaryHyp = hypotheses[0];

      const dialogue = generateDialogue(testData, results, primaryHyp);
      expect(dialogue.situation).toBeDefined();
      expect(dialogue.modules.length).toBeGreaterThan(0);
      expect(dialogue.economics.totalInvestment).toBeGreaterThanOrEqual(0);
      expect(dialogue.objections.length).toBeGreaterThan(0);
    });
  });

  describe("Integration tests", () => {
    it("should work with low-performing car wash", () => {
      const results = calculateCarWashMetrics(testData);
      const hypotheses = generateHypotheses(testData, results);

      // testData has 300000 revenue, which is at industry average (unprofitable mode)
      expect(results.profitabilityMode).toBe("unprofitable");
      expect(hypotheses.length).toBeGreaterThan(0);
      expect(hypotheses[0].priority).toBe(1);
    });

    it("should work with high-performing car wash", () => {
      const profitableData = { ...testData, monthlyRevenue: 550000, machinesPerDay: 10 };
      const results = calculateCarWashMetrics(profitableData);
      const hypotheses = generateHypotheses(profitableData, results);

      expect(results.profitabilityMode).toBe("profitable");
      expect(hypotheses.length).toBeGreaterThan(0);
    });

    it("should work with rich business data", () => {
      const richData: CarWashData = {
        carWashName: "Премиум Мойка",
        numberOfPosts: 4,
        workingHours: "12",

        ordersPerMonthPerPost: 150,
        monthlyRevenue: 300000,
        workPattern: "booking-queue",
        onlineBookingChannels: ["yandex"],
        staffStability: "stable",
        motivationType: "percent-only",
        motivationPercent: 25,
        isRented: true,
        targetMonthlyRevenue: 500000,
        yandexRating: 4.5,
        hasDiscounts: true,
        discountPercent: 10,
      };

      const results = calculateCarWashMetrics(richData);
      const hypotheses = generateHypotheses(richData, results);
      const primaryHyp = hypotheses[0];
      const solutions = generateSolutions(richData, results, primaryHyp);
      const dialogue = generateDialogue(richData, results, primaryHyp);

      // richData has 300000 revenue, which is at industry average (unprofitable mode)
      expect(results.profitabilityMode).toBe("unprofitable");
      expect(hypotheses.length).toBeGreaterThan(0);
      expect(solutions.length).toBeGreaterThan(0);
      expect(dialogue.economics.totalInvestment).toBeDefined();
    });
  });
});
