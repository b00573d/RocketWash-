import { HelpCircle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useState } from "react";

interface ParameterExplanation {
  title: string;
  description: string;
  formula?: string;
  example?: string;
  impact?: string;
}

const PARAMETER_EXPLANATIONS: Record<string, ParameterExplanation> = {
  // Solution Metrics
  paybackPeriod: {
    title: "Окупаемость (месяцы, LTV 4 месяца)",
    description: "Количество месяцев, за которые решение окупит себя за счёт сэкономленных потерь или дополнительного дохода (LTV 4 месяца).",
    formula: "Окупаемость = Месячная стоимость решения / Месячный эффект (LTV за 4 месяца)",
    example: "Персональное приложение стоит 4500₽/месяц, увеличивает повторные визиты на 20% = 115.000₽ эффект. Окупаемость = 4500 / 115.000 = 0.039 месяца (примерно 1 день)",
    impact: "Чем ниже окупаемость, тем быстрее решение начнёт приносить прибыль",
  },
  monthlyCost: {
    title: "Месячная стоимость (₽)",
    description: "Сумма, которую нужно потратить каждый месяц на реализацию решения.",
    formula: "Зависит от типа решения (чат-бот, CRM, обучение и т.д.)",
    example: "Персональное приложение: 4500₽/месяц фиксированная подписка. Чат-бот: 4000₽ за 1 пост",
    impact: "Выше стоимость = дольше окупаемость, но может быть больше эффект"
  },
  monthlyEffect: {
    title: "Месячный эффект (₽, LTV 4 месяца)",
    description: "Сумма денег, которую решение сэкономит или принесёт дополнительно каждый месяц (LTV за 4 месяца).",
    formula: "Эффект = Установленные клиенты x Средний чек x Множитель повторных визитов (1.5x) x Маржа (20%)",
    example: "Персональное приложение: +20% повторных визитов от установки на 30 клиентов = 115.000₽ эффект",
    impact: "Выше эффект = быстрее окупаемость = выше годовая прибыль"
  },
  annualProfit: {
    title: "Годовая прибыль (₽)",
    description: "Чистая прибыль от решения за год (эффект минус стоимость, LTV 4 месяца).",
    formula: "Годовая прибыль = (Месячный эффект - Месячная стоимость) x 12 месяцев (LTV = 4 месяца)",
    example: "(115.000 - 4500) x 12 = 1.326.000₽ годовой прибыли",
    impact: "Показывает реальную выгоду от внедрения решения за год (LTV = 4 месяца)"
  },
  roi: {
    title: "ROI (Возврат инвестиций, %)",
    description: "Процент прибыли, который вы получите на каждый рубль, потраченный на решение.",
    formula: "ROI = (Годовой эффект - Годовая стоимость) / Годовая стоимость x 100% (LTV = 4 месяца)",
    example: "(62400 - 48000) / 48000 x 100% = 30% ROI (LTV 4 месяца)",
    impact: "ROI > 100% = решение выгодно. ROI > 300% = очень выгодно (при LTV 4 месяца)"
  },
  ltv: {
    title: "LTV (Lifetime Value) клиента за 4 месяца",
    description: "Общая сумма денег, которую один клиент потратит за 4 месяца (период обновления клиентской базы).",
    formula: "LTV = Средний чек x Частота покупок x 4 месяца",
    example: "1300₽ x 1 раз/месяц x 4 месяца = 5200₽ LTV",
    impact: "Выше LTV = выше потери при потере клиента = выше эффект от решений"
  },
  savedClients: {
    title: "Спасённые клиенты (шт.)",
    description: "Количество клиентов, которых решение спасит от ухода в месяц.",
    formula: "Зависит от типа решения и текущей ситуации",
    example: "Персональное приложение увеличивает повторные визиты на 20% от установленных клиентов",
    impact: "Каждый спасённый клиент = LTV x 4 месяца дополнительного дохода (период обновления клиентской базы)"
  },

  // Form Parameters
  numberOfPosts: {
    title: "Количество постов",
    description: "Количество рабочих мест (постов) на вашей мойке, где одновременно могут мыться машины.",
    formula: "Каждый пост может обслуживать определённое количество машин в день",
    example: "Если у вас 2 поста, и каждый может помыть 10 машин в день, то всего 20 машин в день",
    impact: "Больше постов = больше машин в день = выше выручка"
  },
  ordersPerMonthPerPost: {
    title: "Заказов в месяц на пост",
    description: "Общее количество заказов (машин), которые обслуживает один пост за месяц.",
    formula: "Заказы/месяц = Машины в день x Дни работы",
    example: "Если пост обслуживает 10 машин/день, то за месяц: 10 x 30 = 300 заказов",
    impact: "Больше заказов = выше загруженность = выше выручка"
  },
  monthlyRevenue: {
    title: "Выручка на пост/месяц (₽)",
    description: "Общая сумма денег, которую приносит один пост за месяц.",
    formula: "Выручка = Машины в день x Средний чек x Дни работы",
    example: "10 машин x 1300₽ x 30 дней = 390,000₽",
    impact: "Выручка показывает, насколько загружена мойка"
  },
  avgCheck: {
    title: "Средний чек (₽)",
    description: "Средняя сумма, которую платит один клиент за одну мойку.",
    formula: "Сумма всех чеков за месяц / Количество клиентов",
    example: "Если клиент платит 1000-1500₽ за мойку, средний чек примерно 1300₽",
    impact: "Выше чек = выше прибыль с каждого клиента"
  },
  targetMonthlyRevenue: {
    title: "Целевая выручка на пост/месяц (₽)",
    description: "Сумма, которую вы хотите получить с одного поста в месяц.",
    formula: "Обычно 500,000-550,000₽ для стабильной работы ручной мойки",
    example: "Если цель 500,000₽, то нужно 500,000 / 1300 = 385 клиентов в месяц",
    impact: "Показывает, достаточна ли текущая загруженность"
  },
  workingHours: {
    title: "Режим работы",
    description: "Сколько часов в день работает мойка.",
    formula: "12 часов или 24 часа в сутки",
    example: "12 часов: 8:00-20:00 | 24 часа: круглосуточно",
    impact: "24 часа = больше клиентов, но выше расходы"
  },
  yandexRating: {
    title: "Оценка на Яндекс Картах (1-5)",
    description: "Средняя оценка вашей мойки от клиентов на Яндекс Картах.",
    formula: "Среднее значение всех оценок клиентов",
    example: "4.5 звёзды = хороший сервис, 3.5 = есть проблемы",
    impact: "Низкая оценка = потеря клиентов, высокая = привлечение новых"
  },
  staffStability: {
    title: "Стабильность команды",
    description: "Насколько часто меняется персонал на вашей мойке.",
    formula: "Стабильная = мало текучки | Текучка = частая смена сотрудников",
    example: "Стабильная команда может обслуживать до 10 машин/день на пост",
    impact: "Нестабильная команда = ниже качество = ниже оценки"
  },
  workPattern: {
    title: "Режим работы с клиентами",
    description: "Как клиенты записываются и приезжают на мойку.",
    formula: "Очередь = без записи | Бронь = с предварительной записью",
    example: "Только очередь = непредсказуемо | Только бронь = стабильно",
    impact: "Бронь = лучше планирование = выше эффективность"
  },
};

interface ParameterTooltipProps {
  paramName: keyof typeof PARAMETER_EXPLANATIONS;
  className?: string;
}

export function ParameterTooltip({ paramName, className = "" }: ParameterTooltipProps) {
  const [open, setOpen] = useState(false);
  const explanation = PARAMETER_EXPLANATIONS[paramName];

  if (!explanation) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center justify-center ml-1 text-gray-400 hover:text-blue-500 transition-colors ${className}`}
        title={`Узнать подробнее о параметре "${explanation.title}"`}
      >
        <HelpCircle size={16} />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{explanation.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <h4 className="font-semibold text-sm text-gray-700 mb-1">Описание</h4>
              <p className="text-sm text-gray-600">{explanation.description}</p>
            </div>

            {explanation.formula && (
              <div>
                <h4 className="font-semibold text-sm text-gray-700 mb-1">Как считается</h4>
                <p className="text-sm text-gray-600">{explanation.formula}</p>
              </div>
            )}

            {explanation.example && (
              <div>
                <h4 className="font-semibold text-sm text-gray-700 mb-1">Пример</h4>
                <p className="text-sm text-gray-600">{explanation.example}</p>
              </div>
            )}

            {explanation.impact && (
              <div>
                <h4 className="font-semibold text-sm text-gray-700 mb-1">Как это влияет</h4>
                <p className="text-sm text-gray-600">{explanation.impact}</p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
