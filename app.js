class MarketOIAnalysis {
    constructor() {
        this.data = {};
        this.dates = [
            '14040726', '14040727', '14040728', '14040729', '14040730',
            '14040803', '14040804', '14040805', '14040806'
        ];
        this.chart = null;
        this.marketOI = {};
        this.maxDisplayDays = 21;
    }

    async init() {
        try {
            console.log('🔍 بررسی فایل‌های موجود...');
            await this.loadAllData();

            if (Object.keys(this.data).length === 0) {
                console.error('❌ هیچ داده‌ای بارگذاری نشد!');
                this.showError('داده‌ای برای نمایش وجود ندارد');
                return;
            }

            this.calculateMarketOI();
            this.renderChart();
            this.updateStats();
            this.addTooltips();
            console.log('✅ تحلیل کامل شد');
        } catch (error) {
            console.error('خطا در اجرای برنامه:', error);
            this.showError(error.message);
        }
    }

    async loadAllData() {
        const loadedDates = [];

        for (const date of this.dates) {
            try {
                const response = await fetch(`processed_data_${date}.json`);
                if (!response.ok) {
                    console.warn(`⚠️ فایل ${date} یافت نشد`);
                    continue;
                }
                const jsonData = await response.json();
                this.data[date] = jsonData;
                loadedDates.push(date);
                console.log(`✅ ${date}: ${jsonData.length} نماد بارگذاری شد`);
            } catch (error) {
                console.warn(`⚠️ خطا در بارگذاری ${date}:`, error.message);
            }
        }

        this.dates = loadedDates;
        console.log(`📊 مجموع ${this.dates.length} روز داده بارگذاری شد`);
    }

    showError(message) {
        const statsContainer = document.getElementById('statsContainer');
        if (statsContainer) {
            statsContainer.innerHTML = `
                <div class="error-message" style="color: red; padding: 20px; text-align: center;">
                    ⚠️ ${message}
                </div>
            `;
        }
    }

    getDisplayDates() {
        if (this.dates.length > this.maxDisplayDays) {
            return this.dates.slice(-this.maxDisplayDays);
        }
        return this.dates;
    }

    calculateMarketOI() {
        this.marketOI = {};

        for (const date of this.dates) {
            if (!this.data[date]) continue;

            let totalBuyFlow = 0;
            let totalSellFlow = 0;
            let totalWeight = 0;
            let validSymbols = 0;

            const filteredData = this.data[date].filter(item =>
                item.volume_7days >= (0.6 * item.monthly_volume)
            );

            filteredData.forEach(item => {
                const weight = item.volume_7days || 1;

                let buyFlow = 0;
                if (item.buy_ratio < 1) {
                    buyFlow = (1 - item.buy_ratio) * weight;
                } else {
                    buyFlow = -(item.buy_ratio - 1) * weight;
                }

                let sellFlow = 0;
                if (item.sell_ratio > 1) {
                    sellFlow = -(item.sell_ratio - 1) * weight;
                } else {
                    sellFlow = (1 - item.sell_ratio) * weight;
                }

                totalBuyFlow += buyFlow;
                totalSellFlow += sellFlow;
                totalWeight += weight;
                validSymbols++;
            });

            if (totalWeight > 0) {
                this.marketOI[date] = {
                    buyOI: totalBuyFlow / totalWeight,
                    sellOI: totalSellFlow / totalWeight,
                    netOI: (totalBuyFlow - totalSellFlow) / totalWeight,
                    symbolCount: validSymbols,
                    totalSymbols: this.data[date].length,
                    filteredSymbols: filteredData.length,
                    totalVolume: totalWeight
                };
            }
        }

        console.log('📈 محاسبه OI برای', Object.keys(this.marketOI).length, 'روز انجام شد');
    }

    renderChart() {
        const canvas = document.getElementById('oiChart');
        if (!canvas) {
            console.error('❌ Canvas برای نمودار یافت نشد!');
            return;
        }

        const ctx = canvas.getContext('2d');
        const displayDates = this.getDisplayDates();

        const labels = displayDates.map(d => this.formatDate(d));
        const buyData = displayDates.map(d => this.marketOI[d]?.buyOI || 0);
        const sellData = displayDates.map(d => this.marketOI[d]?.sellOI || 0);
        const netData = displayDates.map(d => this.marketOI[d]?.netOI || 0);

        const maPeriod = Math.max(2, Math.floor(displayDates.length / 2));
        const trendData = this.calculateMovingAverage(netData, maPeriod);

        const pointColors = netData.map(value =>
            value < 0 ? 'rgba(34, 197, 94, 1)' : 'rgba(239, 68, 68, 1)'
        );

        if (this.chart) {
            this.chart.destroy();
        }

        this.chart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels,
                datasets: [
                    {
                        label: 'OI خرید',
                        data: buyData,
                        backgroundColor: 'rgba(34, 197, 94, 0.7)',
                        borderColor: 'rgba(34, 197, 94, 1)',
                        borderWidth: 2,
                        borderRadius: 8,
                        barThickness: displayDates.length > 10 ? 25 : 40,
                        order: 0
                    },
                    {
                        label: 'OI فروش',
                        data: sellData,
                        backgroundColor: 'rgba(239, 68, 68, 0.7)',
                        borderColor: 'rgba(239, 68, 68, 1)',
                        borderWidth: 2,
                        borderRadius: 8,
                        barThickness: displayDates.length > 10 ? 25 : 40,
                        order: 0
                    },
                    {
                        label: 'خالص OI',
                        data: netData,
                        type: 'line',
                        borderColor: 'rgba(251, 191, 36, 1)',
                        backgroundColor: 'rgba(251, 191, 36, 0.1)',
                        borderWidth: 3,
                        pointRadius: 6,
                        pointBackgroundColor: pointColors,
                        pointBorderColor: pointColors,
                        pointBorderWidth: 2,
                        tension: 0.2,
                        order: 1
                    },
                    {
                        label: `خط روند (MA ${maPeriod})`,
                        data: trendData,
                        type: 'line',
                        borderColor: 'rgba(156, 163, 175, 0.8)',
                        borderWidth: 2,
                        borderDash: [5, 5],
                        pointRadius: 0,
                        tension: 0.3,
                        fill: false,
                        order: 2
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        labels: { font: { size: 14 }, padding: 15, usePointStyle: true }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(0,0,0,0.8)',
                        padding: 12,
                        displayColors: true,
                        callbacks: {
                            afterLabel: context => {
                                const date = displayDates[context.dataIndex];
                                const data = this.marketOI[date];
                                if (data) {
                                    return `تعداد نماد: ${data.filteredSymbols}/${data.totalSymbols}`;
                                }
                                return '';
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(107, 114, 128, 0.1)' },
                        ticks: {
                            font: { size: displayDates.length > 15 ? 10 : 12 },
                            color: '#6B7280',
                            maxRotation: 45,
                            minRotation: displayDates.length > 10 ? 45 : 0
                        }
                    },
                    y: {
                        grid: { color: 'rgba(107, 114, 128, 0.1)' },
                        ticks: {
                            font: { size: 12 },
                            color: '#6B7280',
                            callback: value => value.toFixed(2)
                        },
                        title: {
                            display: true,
                            text: 'Open Interest (میانگین وزنی)',
                            font: { size: 14 }
                        }
                    }
                }
            }
        });
    }

    calculateMovingAverage(data, period) {
        const result = [];
        for (let i = 0; i < data.length; i++) {
            if (i < period - 1) {
                result.push(null);
            } else {
                let sum = 0;
                for (let j = 0; j < period; j++) {
                    sum += data[i - j];
                }
                result.push(sum / period);
            }
        }
        return result;
    }

    updateStats() {
        const displayDates = this.getDisplayDates();
        if (displayDates.length === 0) return;

        const lastDate = displayDates[displayDates.length - 1];
        const firstDate = displayDates[0];
        const previousDate = displayDates.length > 1 ? displayDates[displayDates.length - 2] : firstDate;

        const lastOI = this.marketOI[lastDate];
        const firstOI = this.marketOI[firstDate];
        const previousOI = this.marketOI[previousDate];

        if (!(lastOI && firstOI)) return;

        const updateStat = (valueId, changeId, value, valueStart, iconPositive, iconNegative, positiveIsGood) => {
            const valueElement = document.getElementById(valueId);
            const changeElement = document.getElementById(changeId);
            if (!valueElement || !changeElement) return;

            valueElement.textContent = value.toFixed(3);

            const base = valueStart === 0 ? null : valueStart;
            const change = base === null ? null : ((value - valueStart) / Math.abs(base) * 100);
            if (change === null) {
                changeElement.textContent = 'بدون داده مرجع';
                changeElement.className = 'stat-change';
            } else {
                changeElement.textContent = `${change > 0 ? iconPositive : iconNegative} ${Math.abs(change).toFixed(1)}%`;
                const trendClass = (change > 0) === positiveIsGood ? 'positive' : 'negative';
                changeElement.className = `stat-change ${trendClass}`;
            }
        };

        updateStat('buyOI', 'buyChange', lastOI.buyOI, firstOI.buyOI, '📈', '📉', false);
        updateStat('sellOI', 'sellChange', lastOI.sellOI, firstOI.sellOI, '📈', '📉', true);
        updateStat('netOI', 'netChange', lastOI.netOI, firstOI.netOI, '📈', '📉', false);

        const trend = this.analyzeTrend();
        const trendElement = document.getElementById('trend');
        if (trendElement) {
            trendElement.textContent = trend.text;
            trendElement.className = `stat-value ${trend.class}`;
        }

        const trendInfoElement = document.getElementById('trendInfo');
        if (trendInfoElement) {
            trendInfoElement.textContent = `بر اساس ${displayDates.length} روز`;
        }

        this.addTooltips(); // refresh tooltips with new data context
    }

    analyzeTrend() {
        const displayDates = this.getDisplayDates();
        const values = displayDates.map(d => this.marketOI[d]?.netOI || 0);
        const lastValue = values[values.length - 1];
        const avgValue = values.reduce((a, b) => a + b, 0) / values.length;

        let trendSlope = 0;
        if (values.length > 1) {
            const mid = Math.floor(values.length / 2);
            const avgFirst = values.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
            const avgSecond = values.slice(mid).reduce((a, b) => a + b, 0) / (values.length - mid);
            trendSlope = avgSecond - avgFirst;
        }

        if (lastValue < -0.05 && trendSlope < -0.02) {
            return { text: '✅ پول هوشمند خریدار', class: 'positive' };
        }
        if (lastValue < 0 || (avgValue < 0 && trendSlope < 0)) {
            return { text: '📉 تمایل به خرید', class: 'positive' };
        }
        if (Math.abs(lastValue) < 0.02 && Math.abs(trendSlope) < 0.01) {
            return { text: '➖ خنثی', class: '' };
        }
        if (lastValue > 0.05 && trendSlope > 0.02) {
            return { text: '❌ فشار فروشنده', class: 'negative' };
        }
        return { text: '⚠️ فروشندگان فعال', class: 'negative' };
    }

    addTooltips() {
        const displayDates = this.getDisplayDates();
        if (displayDates.length === 0) return;

        const lastDate = displayDates[displayDates.length - 1];
        const firstDate = displayDates[0];
        const previousDate = displayDates.length > 1 ? displayDates[displayDates.length - 2] : firstDate;

        const lastOI = this.marketOI[lastDate];
        const firstOI = this.marketOI[firstDate];
        const previousOI = this.marketOI[previousDate];

        if (!(lastOI && firstOI)) return;

        const dayChange = (current, prev) => {
            if (!prev || prev === 0) return null;
            return ((current - prev) / Math.abs(prev) * 100);
        };
        const periodChange = (current, start) => {
            if (!start || start === 0) return null;
            return ((current - start) / Math.abs(start) * 100);
        };

        const cards = document.querySelectorAll('.stat-card');
        if (cards[0]) {
            const daily = dayChange(lastOI.buyOI, previousOI?.buyOI);
            const period = periodChange(lastOI.buyOI, firstOI.buyOI);
            cards[0].title =
                `📊 OI خرید\n━━━━━━━━━━━━━━━\n` +
                `مقدار فعلی: ${lastOI.buyOI.toFixed(3)}\n` +
                `تغییر روزانه: ${daily === null ? 'نامشخص' : daily.toFixed(1) + '%'}\n` +
                `تغییر دوره: ${period === null ? 'نامشخص' : period.toFixed(1) + '%'}\n\n` +
                `✅ مقدار منفی = پول هوشمند خریدار\n❌ مقدار مثبت = فشار فروشندگان`;
        }
        if (cards[1]) {
            const daily = dayChange(lastOI.sellOI, previousOI?.sellOI);
            const period = periodChange(lastOI.sellOI, firstOI.sellOI);
            cards[1].title =
                `📊 OI فروش\n━━━━━━━━━━━━━━━\n` +
                `مقدار فعلی: ${lastOI.sellOI.toFixed(3)}\n` +
                `تغییر روزانه: ${daily === null ? 'نامشخص' : daily.toFixed(1) + '%'}\n` +
                `تغییر دوره: ${period === null ? 'نامشخص' : period.toFixed(1) + '%'}\n\n` +
                `✅ مقدار منفی = فروشندگان فعال\n❌ مقدار مثبت = کاهش فشار فروش`;
        }
        if (cards[2]) {
            const daily = dayChange(lastOI.netOI, previousOI?.netOI);
            const period = periodChange(lastOI.netOI, firstOI.netOI);
            cards[2].title =
                `📊 خالص OI\n━━━━━━━━━━━━━━━\n` +
                `مقدار فعلی: ${lastOI.netOI.toFixed(3)}\n` +
                `تغییر روزانه: ${daily === null ? 'نامشخص' : daily.toFixed(1) + '%'}\n` +
                `تغییر دوره: ${period === null ? 'نامشخص' : period.toFixed(1) + '%'}\n\n` +
                `✅ مقدار منفی = پول هوشمند خریدار\n❌ مقدار مثبت = پول هوشمند فروشنده`;
        }
        if (cards[3]) {
            cards[3].title =
                `📊 روند کلی بازار\n━━━━━━━━━━━━━━━\n` +
                `آخرین خالص OI: ${lastOI.netOI.toFixed(3)}\n` +
                `میانگین دوره: ${(displayDates.reduce((acc, d) => acc + (this.marketOI[d]?.netOI || 0), 0) / displayDates.length).toFixed(3)}\n\n` +
                `تفسیر: ${document.getElementById('trend')?.textContent || '—'}`;
        }
    }

    formatDate(dateStr) {
        if (dateStr.length === 8) {
            return `${dateStr.slice(4, 6)}/${dateStr.slice(6, 8)}`;
        }
        return dateStr;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    console.log('🚀 شروع تحلیل داده‌ها...');
    const analysis = new MarketOIAnalysis();
    analysis.init();
});
