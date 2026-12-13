// Тестовый генератор: N выходов (out1..outN), каждый отправляет
// масштабируемый синус 0..100. Каналы сдвинуты по фазе (phase),
// чтобы на Winamp-матрице получалась бегущая волна.
const { Device, Port, Rule } = require('vrack2-core');

class SineWave extends Device {
    /**
     * Описание устройства
     * */
    description() {
        return 'Тестовый генератор: N выходов `out1..outN`, каждый отправляет синус 0..100 (50+50*sin). Каналы сдвинуты по фазе — удобно гонять волну по MatrixBars';
    }

    /**
     * Определяем параметры устройства
     * */
    checkOptions() {
        return {
            channels: Rule.number().integer().min(1).max(256).default(6)
                .description('Количество выходов: out1..outN'),
            period: Rule.number().integer().min(100).max(60000).default(4000)
                .description('Период синуса, мс'),
            phase: Rule.number().min(0).max(1).default(0.5)
                .description('Сдвиг фазы на каждый следующий канал (доля периода)'),
            step: Rule.number().integer().min(20).max(10000).default(50)
                .description('Интервал между отправками значений, мс')
        };
    }

    /**
     * Определяем ВЫХОДЫ — значения синуса (динамические: out1..outN)
     * */
    outputs() {
        return {
            'out%d': Port.standard()
                .dynamic(this.options.channels)
                .noCapture()
                .description('Канал N: значение синуса 0..100')
        };
    }

    /**
     * Запуск: включаем генерацию
     * */
    onStart() {
        this.t = 0;
        this.terminal(`SineWave: ${this.options.channels} канал(ов), период ${this.options.period} мс, шаг ${this.options.step} мс`);
        this.timer = setInterval(() => this.tick(), this.options.step);
    }

    /**
     * Тик: сдвигаем время и отправляем значение каждого канала
     * */
    tick() {
        this.t += this.options.step;
        const values = [];
        for (let i = 0; i < this.options.channels; i++) {
            const phase = (i * this.options.phase) % 1;
            const v = Math.round(50 + 50 * Math.sin(2 * Math.PI * (this.t / this.options.period + phase)));
            values.push(v);
            const port = this.ports.output['out' + (i + 1)];
            if (port.connected) port.push(v);
        }
        this.shares = { values, at: Date.now() };
        this.render();
    }
}

module.exports = SineWave;