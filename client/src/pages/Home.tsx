import React, { useState, useEffect } from "react";
import { AlertCircle, TrendingUp, Copy, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ParameterTooltip } from "@/components/ParameterTooltip";

import { calculateCarWashMetrics, generateHypotheses, generateSolutions, generateDialogue } from "@/lib/calculations";
import type { CarWashData, CalculationResults, Hypothesis, Solution } from "@/lib/calculations";
import { formatNumber } from "@/lib/format";

const DEFAULT_FORM_DATA: CarWashData = {
  carWashName: "",
  numberOfPosts: 1,
  workingHours: "12",
  ordersPerMonthPerPost: 300,
  totalOrdersPerMonth: 300, // Will be calculated as ordersPerMonthPerPost * numberOfPosts
  monthlyRevenue: 500000,
  avgCheck: 2500,
  targetMonthlyRevenue: 500000,
  workPattern: "online_app-queue",
  onlineBookingChannels: [],
  staffStability: "stable",
  motivationType: "percent-only",
  motivationPercent: 25,
  isRented: true,
  hasDiscounts: false,
  discountPercent: 0,
  yandexRating: 4.5 as number,
};

const toast = {
  error: (msg: string) => alert(msg),
  success: (msg: string) => console.log(msg),
};

export default function Home() {
  const [formData, setFormData] = useState<CarWashData>(() => {
    if (typeof window === "undefined") return DEFAULT_FORM_DATA;
    try {
      const saved = localStorage.getItem("carWashFormData");
      return saved ? JSON.parse(saved) : DEFAULT_FORM_DATA;
    } catch {
      return DEFAULT_FORM_DATA;
    }
  });

  const [results, setResults] = useState<CalculationResults | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const saved = localStorage.getItem("carWashResults");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [hypotheses, setHypotheses] = useState<Hypothesis[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem("carWashHypotheses");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [solutions, setSolutions] = useState<Solution[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem("carWashSolutions");
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      // Filter out old chatbot-reviews to prevent duplicate key errors
      if (Array.isArray(parsed)) {
        return parsed.filter((sol: any) => sol.id !== "chatbot-reviews");
      }
      return [];
    } catch {
      return [];
    }
  });

  const [copied, setCopied] = useState(false);
  const [errors, setErrors] = useState<Set<keyof CarWashData>>(new Set());
  const [missingOptional, setMissingOptional] = useState<string[]>([]);
  
  // Validation function - two-level system
  const validateForm = (): boolean => {
    const newErrors = new Set<keyof CarWashData>();
    
    // LEVEL 1: REQUIRED fields only
    if (!formData.monthlyRevenue || formData.monthlyRevenue < 1) newErrors.add("monthlyRevenue");
    if (!formData.numberOfPosts || formData.numberOfPosts < 1) newErrors.add("numberOfPosts");
    if (!formData.workingHours) newErrors.add("workingHours");
    if (!formData.avgCheck || formData.avgCheck < 1) newErrors.add("avgCheck");
    
    // If discounts are enabled, discount percentage is required
    if (formData.hasDiscounts && (!formData.discountPercent || formData.discountPercent < 1)) {
      newErrors.add("discountPercent");
    }
    
    setErrors(newErrors);
    
    // LEVEL 2: Check OPTIONAL fields for warning message (but don't block analysis)
    const missing: string[] = [];
    if (!formData.ordersPerMonthPerPost || formData.ordersPerMonthPerPost < 1) {
      missing.push("Заказов в месяц на пост");
    }
    setMissingOptional(missing);
    
    // Note: We don't block analysis if orders are missing
    // Orders are optional - system will calculate from revenue/avgCheck if needed
    
    // Scroll to first error
    if (newErrors.size > 0) {
      const firstErrorField = Array.from(newErrors)[0];
      const element = document.querySelector(`[data-field="${firstErrorField}"]`);
      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
    
    return newErrors.size === 0;
  };
  
  // Save to localStorage whenever state changes
  useEffect(() => {
    localStorage.setItem("carWashFormData", JSON.stringify(formData));
  }, [formData]);

  // Initialize totalOrdersPerMonth on mount
  useEffect(() => {
    setFormData(prev => ({
      ...prev,
      totalOrdersPerMonth: prev.ordersPerMonthPerPost * prev.numberOfPosts
    }));
  }, []);

  useEffect(() => {
    if (results) localStorage.setItem("carWashResults", JSON.stringify(results));
  }, [results]);

  useEffect(() => {
    if (hypotheses.length > 0) localStorage.setItem("carWashHypotheses", JSON.stringify(hypotheses));
  }, [hypotheses]);

  useEffect(() => {
    if (solutions.length > 0) localStorage.setItem("carWashSolutions", JSON.stringify(solutions));
  }, [solutions]);

  const handleInputChange = (field: keyof CarWashData, value: any) => {
    setFormData((prev) => {
      const updated = { ...prev, [field]: value };
      // When monthlyRevenue changes, also update targetMonthlyRevenue if not explicitly set
      if (field === "monthlyRevenue" && !updated.targetMonthlyRevenue) {
        updated.targetMonthlyRevenue = value;
      }
      // When ordersPerMonthPerPost or numberOfPosts changes, recalculate totalOrdersPerMonth
      if (field === "ordersPerMonthPerPost" || field === "numberOfPosts") {
        updated.totalOrdersPerMonth = updated.ordersPerMonthPerPost * updated.numberOfPosts;
      }
      return updated;
    });
  };

  const handleAnalyze = () => {
    if (!validateForm()) {
      return;
    }

    const calcResults = calculateCarWashMetrics(formData);
    const hyps = generateHypotheses(formData, calcResults);
    // Generate solutions for ALL hypotheses and flatten the array
    const sols = hyps.flatMap((hyp) => generateSolutions(formData, calcResults, hyp));
    // Sort by priority (lower priority number = higher priority)
    sols.sort((a, b) => (a.priority || 999) - (b.priority || 999));

    setResults(calcResults);
    setHypotheses(hyps);
    setSolutions(sols);

    setErrors(new Set()); // Clear errors on successful analysis
    console.log("Анализ выполнен!");
  };

  const handleReset = () => {
    setFormData(DEFAULT_FORM_DATA);
    setResults(null);
    setHypotheses([]);
    setSolutions([]);
    localStorage.removeItem("carWashFormData");
    localStorage.removeItem("carWashResults");
    localStorage.removeItem("carWashHypotheses");
    localStorage.removeItem("carWashSolutions");
    console.log("Форма очищена");
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    console.log("Скопировано в буфер обмена");
    setTimeout(() => setCopied(false), 2000);
  };

  const primaryHypothesis = hypotheses[0];
  const dialogue = primaryHypothesis && solutions.length > 0 ? generateDialogue(formData, results!, primaryHypothesis) : null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50">
      {/* Header */}
      <div className="border-b bg-white shadow-sm">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">🚀 Экспертная Система</h1>
              <p className="text-sm text-gray-600 mt-1">Анализ автомоек и подбор решений</p>
            </div>
            <p className="text-xs text-gray-500">Инструмент для менеджеров по продажам</p>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Form */}
          <div>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span>📊 Данные мойки</span>
                </CardTitle>
                <p className="text-xs text-gray-600 mt-2">Заполните информацию о клиенте</p>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Car Wash Name */}
                <div data-field="carWashName">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Название мойки <span className="text-gray-400">(опционально)</span></label>
                  <Input
                    placeholder="Введите название"
                    value={formData.carWashName}
                    onChange={(e) => handleInputChange("carWashName", e.target.value)}
                  />
                </div>

                {/* Posts and Hours */}
                <div className="grid grid-cols-2 gap-4">
                  <div data-field="numberOfPosts" className={errors.has("numberOfPosts") ? "border-2 border-red-500 p-2 rounded" : ""}>
                    <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center">
                      Постов <span className="text-red-600">*</span>
                      <ParameterTooltip paramName="numberOfPosts" />
                    </label>
                  <Input
                    type="number"
                    min="1"
                    value={formData.numberOfPosts || ""}
                    onChange={(e) => handleInputChange("numberOfPosts", e.target.value ? parseInt(e.target.value) : 0)}
                    className={errors.has("numberOfPosts") ? "border-red-500" : ""}
                  />
                    {errors.has("numberOfPosts") && <p className="text-red-600 text-xs mt-1">Обязательно</p>}
                  </div>
                  <div data-field="workingHours" className={errors.has("workingHours") ? "border-2 border-red-500 p-2 rounded" : ""}>
                    <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center">
                      Режим работы <span className="text-red-600">*</span>
                      <ParameterTooltip paramName="workingHours" />
                    </label>
                    <Select value={formData.workingHours} onValueChange={(value) => handleInputChange("workingHours", value)}>
                      <SelectTrigger className={errors.has("workingHours") ? "border-red-500" : ""}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="12">12 часов</SelectItem>
                        <SelectItem value="24">24 часа</SelectItem>
                      </SelectContent>
                    </Select>
                    {errors.has("workingHours") && <p className="text-red-600 text-xs mt-1">Обязательно</p>}
                  </div>
                </div>

                {/* Orders Per Month Per Post */}
                <div data-field="ordersPerMonthPerPost">
                  <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center">
                    Заказов в месяц на пост <span className="text-gray-400">(опционально)</span>
                    <ParameterTooltip paramName="ordersPerMonthPerPost" />
                  </label>
                  <Input
                    type="number"
                    value={formData.ordersPerMonthPerPost || ""}
                    onChange={(e) => handleInputChange("ordersPerMonthPerPost", e.target.value ? parseInt(e.target.value) : 0)}
                  />
                </div>

                {/* Monthly Revenue */}
                <div data-field="monthlyRevenue" className={errors.has("monthlyRevenue") ? "border-2 border-red-500 p-2 rounded" : ""}>
                  <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center">
                    Выручка в месяц (₽) <span className="text-red-600">*</span>
                    <ParameterTooltip paramName="monthlyRevenue" />
                  </label>
                  <Input
                    type="number"
                    value={formData.monthlyRevenue || ""}
                    onChange={(e) => handleInputChange("monthlyRevenue", e.target.value ? parseInt(e.target.value) : 0)}
                    className={errors.has("monthlyRevenue") ? "border-red-500" : ""}
                  />
                  {errors.has("monthlyRevenue") && <p className="text-red-600 text-xs mt-1">Обязательное поле</p>}
                </div>

                {/* Average Check */}
                <div data-field="avgCheck">
                  <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center">
                    Средний чек (₽) <span className="text-red-500">*</span>
                    <ParameterTooltip paramName="avgCheck" />
                  </label>
                  <Input
                    type="number"
                    min="1"
                    value={formData.avgCheck || ""}
                    onChange={(e) => handleInputChange("avgCheck", e.target.value ? parseInt(e.target.value) : 0)}
                    className={errors.has("avgCheck") ? "border-red-500" : ""}
                  />
                  {errors.has("avgCheck") && <p className="text-red-600 text-xs mt-1">Обязательное поле</p>}
                </div>

                {/* Yandex Rating */}
                <div data-field="yandexRating" className={errors.has("yandexRating") ? "border-2 border-red-500 p-2 rounded" : ""}>
                  <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center">
                    Оценка на Яндекс Картах (1-5)
                    <ParameterTooltip paramName="yandexRating" />
                  </label>
                  <Input
                    type="text"
                    placeholder="4.5"
                    value={(formData.yandexRating ?? 0) === 0 ? '' : (formData.yandexRating ?? 0)}
                    onChange={(e) => {
                      handleInputChange("yandexRating", e.target.value);
                    }}
                    onBlur={(e) => {
                      const inputValue = e.target.value.trim();
                      if (inputValue === '') {
                        handleInputChange("yandexRating", 0);
                        return;
                      }
                      const normalized = inputValue.replace(',', '.');
                      const num = parseFloat(normalized);
                      if (!isNaN(num) && num >= 1 && num <= 5) {
                        handleInputChange("yandexRating", num);
                      } else {
                        handleInputChange("yandexRating", formData.yandexRating ?? 0);
                      }
                    }}
                    className={errors.has("yandexRating") ? "border-red-500" : ""}
                  />
                  {errors.has("yandexRating") && <p className="text-red-600 text-xs mt-1">Обязательное поле (1-5)</p>}
                </div>

                {/* Work Pattern */}
                <div data-field="workPattern" className={errors.has("workPattern") ? "border-2 border-red-500 p-2 rounded" : ""}>
                  <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center">
                    Режим работы с клиентами
                    <ParameterTooltip paramName="workPattern" />
                  </label>
                  <Select value={formData.workPattern} onValueChange={(value: any) => handleInputChange("workPattern", value)}>
                    <SelectTrigger className={errors.has("workPattern") ? "border-red-500" : ""}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="queue-only">Только живая очередь</SelectItem>
                      <SelectItem value="booking-queue">Запись + очередь</SelectItem>
                      <SelectItem value="booking-only">Только запись</SelectItem>
                    </SelectContent>
                  </Select>
                  {errors.has("workPattern") && <p className="text-red-600 text-xs mt-1">Обязательно</p>}
                </div>

                {/* Online Booking Channels */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Каналы онлайн-записи</label>
                  <div className="space-y-2">
                    {["Яндекс карты", "Персональное приложение", "Telegram", "WhatsApp", "Max"].map((channel) => (
                      <div key={channel} className="flex items-center space-x-2">
                        <Checkbox
                          id={channel}
                          checked={formData.onlineBookingChannels ? formData.onlineBookingChannels.includes(channel) : false}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              handleInputChange("onlineBookingChannels", [...formData.onlineBookingChannels, channel]);
                            } else {
                              handleInputChange("onlineBookingChannels", formData.onlineBookingChannels.filter((c) => c !== channel));
                            }
                          }}
                        />
                        <label htmlFor={channel} className="text-sm text-gray-700 cursor-pointer">
                          {channel}
                        </label>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Staff Stability */}
                <div data-field="staffStability" className={errors.has("staffStability") ? "border-2 border-red-500 p-2 rounded" : ""}>
                  <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center">
                    Стабильность персонала
                    <ParameterTooltip paramName="staffStability" />
                  </label>
                  <Select value={formData.staffStability} onValueChange={(value: any) => handleInputChange("staffStability", value)}>
                    <SelectTrigger className={errors.has("staffStability") ? "border-red-500" : ""}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="turnover">Текучка (есть костяк)</SelectItem>
                      <SelectItem value="stable">Стабильная команда</SelectItem>
                    </SelectContent>
                  </Select>
                  {errors.has("staffStability") && <p className="text-red-600 text-xs mt-1">Обязательно</p>}
                </div>

                {/* Motivation Type */}
                <div data-field="motivationType" className={errors.has("motivationType") ? "border-2 border-red-500 p-2 rounded" : ""}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Система мотивации</label>
                  <Select value={formData.motivationType} onValueChange={(value: any) => handleInputChange("motivationType", value)}>
                    <SelectTrigger className={errors.has("motivationType") ? "border-red-500" : ""}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="salary">Оклад</SelectItem>
                      <SelectItem value="salary-percent">Оклад + проценты</SelectItem>
                      <SelectItem value="percent-only">Просто проценты</SelectItem>
                    </SelectContent>
                  </Select>
                  {errors.has("motivationType") && <p className="text-red-600 text-xs mt-1">Обязательно</p>}
                </div>

                {/* Motivation Percent */}
                {(formData.motivationType === "salary-percent" || formData.motivationType === "percent-only") && (
                  <div data-field="motivationPercent" className={errors.has("motivationPercent") ? "border-2 border-red-500 p-2 rounded" : ""}>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Размер процентов (%)</label>
                    <Input
                      type="number"
                      min="5"
                      max="50"
                      value={formData.motivationPercent || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        handleInputChange("motivationPercent", val ? parseInt(val) : 0);
                      }}
                      className={errors.has("motivationPercent") ? "border-red-500" : ""}
                    />
                    {errors.has("motivationPercent") && <p className="text-red-600 text-xs mt-1">Обязательно</p>}
                  </div>
                )}

                {/* Is Rented */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Форма собственности</label>
                  <Select value={formData.isRented ? "rented" : "owned"} onValueChange={(value) => handleInputChange("isRented", value === "rented")}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="rented">Аренда</SelectItem>
                      <SelectItem value="owned">Своя</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Discounts */}
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="hasDiscounts"
                    checked={formData.hasDiscounts}
                    onCheckedChange={(checked) => handleInputChange("hasDiscounts", checked)}
                  />
                  <label htmlFor="hasDiscounts" className="text-sm text-gray-700 cursor-pointer">
                    Активно используют скидки
                  </label>
                </div>

                {formData.hasDiscounts && (
                  <div data-field="discountPercent" className={errors.has("discountPercent") ? "border-2 border-red-500 p-2 rounded" : ""}>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Размер скидок (%)</label>
                    <Input
                      type="number"
                      min="0"
                      max="50"
                      value={formData.discountPercent || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        handleInputChange("discountPercent", val ? parseInt(val) : 0);
                      }}
                      className={errors.has("discountPercent") ? "border-red-500" : ""}
                    />
                    {errors.has("discountPercent") && <p className="text-red-600 text-xs mt-1">Укажите размер скидок</p>}
                  </div>
                )}

                {/* Target Monthly Revenue */}
                <div data-field="targetMonthlyRevenue" className={errors.has("targetMonthlyRevenue") ? "border-2 border-red-500 p-2 rounded" : ""}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Целевая выручка с мойки за месяц (₽)</label>
                  <Input
                    type="number"
                    value={formData.targetMonthlyRevenue ?? 500000}
                    onChange={(e) => handleInputChange("targetMonthlyRevenue", parseInt(e.target.value) || 500000)}
                    placeholder="500000"
                    className={errors.has("targetMonthlyRevenue") ? "border-red-500" : ""}
                  />
                  {errors.has("targetMonthlyRevenue") && <p className="text-red-600 text-xs mt-1">Обязательное поле</p>}
                </div>

                {/* Warning for missing optional fields */}
                {missingOptional.length > 0 && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded p-3">
                    <p className="text-sm text-yellow-800">
                      <strong>Совет:</strong> Для более подробного анализа заполните: <strong>{missingOptional.join(" и ")}</strong>
                    </p>
                  </div>
                )}

                {/* Buttons */}
                <div className="flex gap-2 pt-4">
                  <Button onClick={handleAnalyze} className="flex-1 bg-blue-600 hover:bg-blue-700">
                    Анализировать
                  </Button>
                  <Button onClick={handleReset} variant="outline" className="flex-1">
                    <RotateCcw className="w-4 h-4 mr-2" />
                    Сброс
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Results */}
          <div className="space-y-6">
            {results ? (
              <>
                {/* Key Metrics */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">📊 Ключевые метрики</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid gap-4" style={{ gridTemplateColumns: formData.ordersPerMonthPerPost && formData.ordersPerMonthPerPost > 0 ? 'repeat(3, 1fr)' : 'repeat(2, 1fr)' }}>
                      <div>
                        <p className="text-xs text-muted-foreground">Текущая выручка</p>
                        <div className="text-2xl font-bold text-gray-900">{formatNumber(formData.monthlyRevenue)}</div>
                        <p className={`text-xs mt-1 ${results.revenueDeviation < 0 ? "text-red-600" : "text-green-600"}`}>
                          {results.revenueDeviation > 0 ? "+" : ""}{results.revenueDeviation.toFixed(0)}% к цели
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Целевая выручка с мойки за месяц</p>
                        <div className="text-2xl font-bold text-blue-600">{formatNumber(formData.targetMonthlyRevenue)}</div>
                        <p className="text-xs mt-1 text-gray-600">Ваша цель за месяц</p>
                      </div>
                      {formData.ordersPerMonthPerPost && formData.ordersPerMonthPerPost > 0 && (
                      <div>
                        <p className="text-xs text-muted-foreground">Загружка поста</p>
                        <div className="text-2xl font-bold text-gray-900">{results.postLoad.toFixed(0)}%</div>
                        <p className={`text-xs mt-1 font-medium ${
                          results.postLoad <= 50 ? "text-red-600" :
                          results.postLoad <= 80 ? "text-yellow-600" :
                          "text-green-600"
                        }`}>
                          {results.postLoad <= 50 ? "Низкая" :
                          results.postLoad <= 80 ? "умеренная" :
                          "высокая"}
                        </p>
                      </div>
                      )}
                    </div>
                    <div className="mt-4 pt-4 border-t">
                      <div className="flex justify-between items-center">
                        <span className="text-sm font-medium">Потери от простоя</span>
                        <span className="text-sm text-red-600">{formatNumber(results.lossesFromDowntime)}/месяц</span>
                      </div>
                      <div className="flex justify-between items-center mt-2">
                        <span className="text-sm font-medium">Режим</span>
                        <span className={`text-sm font-semibold ${results.profitabilityMode === "profitable" ? "text-green-600" : results.profitabilityMode === "stagnation" ? "text-amber-600" : "text-red-600"}`}>
                          {results.profitabilityMode === "profitable" ? "✓ Прибыльность" : results.profitabilityMode === "stagnation" ? "~ Стагнация" : "✗ Убыточно"}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Primary Hypothesis */}
                {primaryHypothesis && (
                  <Card className="border-l-4 border-l-blue-500">
                    <CardHeader>
                      <CardTitle className="text-lg flex items-center gap-2">
                        <AlertCircle className="w-5 h-5 text-blue-600" />
                        {primaryHypothesis.title}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        <div>
                          <p className="text-xs font-semibold text-amber-700 mb-1">Почему это проблема:</p>
                          <p className="text-sm text-foreground">{primaryHypothesis.impact}</p>
                        </div>
                        {primaryHypothesis.causes && primaryHypothesis.causes.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-amber-700 mb-1">Возможные причины:</p>
                            <ul className="text-sm space-y-1">
                              {primaryHypothesis.causes.map((cause, idx) => (
                                <li key={idx} className="text-foreground">
                                  <strong>{cause.title}:</strong> {cause.description}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        <div>
                          <p className="text-xs font-semibold text-amber-700 mb-1">Пример:</p>
                          <p className="text-sm text-foreground italic">"{primaryHypothesis.example}"</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-green-700 mb-1">Решение:</p>
                          <p className="text-sm text-foreground">{primaryHypothesis.solution}</p>
                        </div>
                      </div>
                      {Array.isArray(solutions) && solutions.length > 0 && (
                        <div className="mt-4 space-y-3 border-t pt-4">
                          <h4 className="font-semibold text-sm">💡 Рекомендуемые решения:</h4>
                          {solutions.map((sol, idx) => (
                            <div key={sol.id} className="bg-blue-50 p-3 rounded-lg border-l-4 border-blue-400">
                              <p className="text-sm font-medium text-blue-900 mb-1">{idx + 1}. {sol.name}</p>
                              <p className="text-xs text-blue-700 mb-2">{sol.description}</p>
                              <div className="mt-2 pt-2 border-t border-blue-200 space-y-1">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-semibold text-blue-900 flex items-center">
                                    Месячный эффект: +{formatNumber(sol.monthlyEffect)}₽
                                    <ParameterTooltip paramName="monthlyEffect" className="ml-1" />
                                  </span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-semibold text-blue-900 flex items-center">
                                    Окупаемость: {sol.paybackMonths.toFixed(1)} мес
                                    <ParameterTooltip paramName="paybackPeriod" className="ml-1" />
                                  </span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}

                {/* Dialogue */}
                {dialogue && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg flex items-center gap-2">
                        <TrendingUp className="w-5 h-5 text-green-600" />
                        Готовый диалог для менеджера
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Tabs defaultValue="scenario" className="w-full">
                        <TabsList className="grid w-full grid-cols-5">
                          <TabsTrigger value="scenario" className="text-xs">Сценарий</TabsTrigger>
                          <TabsTrigger value="modules" className="text-xs">Модули</TabsTrigger>
                          <TabsTrigger value="effects" className="text-xs">Эффекты</TabsTrigger>
                          <TabsTrigger value="economics" className="text-xs">Экономика</TabsTrigger>
                          <TabsTrigger value="copy" className="text-xs">Копировать</TabsTrigger>
                        </TabsList>
                        <TabsContent value="scenario" className="mt-4">
                          <p className="text-sm text-foreground whitespace-pre-wrap">{dialogue.situation}</p>
                        </TabsContent>
                        <TabsContent value="modules" className="mt-4">
                          <ul className="text-sm space-y-2">
                            {dialogue.modules.map((mod, idx) => (
                              <li key={idx} className="text-foreground">
                                • {mod}
                              </li>
                            ))}
                          </ul>
                        </TabsContent>
                        <TabsContent value="effects" className="mt-4">
                          <div className="space-y-3">
                            {dialogue.effects.map((effect, idx) => (
                              <div key={idx} className="bg-gray-50 p-3 rounded">
                                <p className="text-sm font-medium text-gray-900">{effect.name}</p>
                                <p className="text-xs text-gray-600 mt-1">{effect.mechanism}</p>
                                <p className="text-sm font-semibold text-green-600 mt-2">+{formatNumber(effect.value)}₽</p>
                              </div>
                            ))}
                          </div>
                        </TabsContent>
                        <TabsContent value="economics" className="mt-4">
                          <div className="space-y-3">
                            <div className="flex justify-between">
                              <span className="text-sm">Инвестиция</span>
                              <span className="text-sm font-semibold">{formatNumber(dialogue.economics.totalInvestment)}₽</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-sm">Месячный эффект</span>
                              <span className="text-sm font-semibold text-green-600">+{formatNumber(dialogue.economics.monthlyEffect)}₽</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-sm">Окупаемость</span>
                              <span className="text-sm font-semibold">{dialogue.economics.paybackMonths.toFixed(1)} мес</span>
                            </div>
                            <div>
                              <p className="text-xs text-gray-600">Годовая прибыль</p>
                              <div className="text-2xl font-bold text-purple-600">+{(dialogue.economics.monthlyEffect * 12 / 1000).toFixed(0)}k₽</div>
                            </div>
                          </div>
                        </TabsContent>
                        <TabsContent value="copy" className="mt-4">
                          <Button onClick={() => copyToClipboard(dialogue.situation)} className="w-full">
                            <Copy className="w-4 h-4 mr-2" />
                            {copied ? "Скопировано!" : "Копировать сценарий"}
                          </Button>
                        </TabsContent>
                      </Tabs>
                    </CardContent>
                  </Card>
                )}
              </>
            ) : (
              <Card>
                <CardContent className="py-12 text-center">
                  <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">Заполните форму и нажмите "Анализировать" для получения результатов</p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
