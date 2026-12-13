const { Device, Port, Rule, Action } = require("vrack2-core");
const util = require("util");
const snapshot = require("./snapshot");

/**
 * vrack2-test.Assert — сверяет то, что пришло с проверяемого устройства, с ожиданием.
 *
 * Каждая линия in1..inN подключена в графе сервиса к выходу проверяемого
 * устройства (тем же веером тот же выход можно вести на vrack2-test.Sink, чтобы
 * значения были видны живьём). Ожидание объявлено в options.expect — рядом с
 * тем, как объявлена проводка, — и выглядит как последовательность значений,
 * которые должны прийти на линию:
 *
 *   { "in1": [30], "in2": [10] }        — на in1 должно прийти ровно [30]
 *   { "in3": { "count": 3 } }           — ровно 3 значения (любых)
 *
 * Всё остальное (диапазон, ритм, «похоже ли это на адекватный поток») —
 * суждение проверяющего, а не сравнение: reading shares проще и честнее, чем
 * матчер, который создаёт иллюзию детерминизма.
 *
 * Прогон (одна фаза = одно ожидание):
 *   serviceDeviceAction { service, device: A, action: 'check' }    — сверить, продолжая накапливать
 *   serviceDeviceAction { service, device: A, action: 'verdict' }  — сверить, подвести итог и начать заново
 *   serviceDeviceAction { service, device: A, action: 'expect', data: { expect: {...} } }
 *                                                                  — задать ожидание следующей фазы и обнулить
 *                                                                    накопленное: один граф теста проходит через
 *                                                                    фазы подача → возмущение → восстановление
 *
 * Значения хранятся как слепки (snapshot.js): примитивы как есть, остальное —
 * текст inspect, поэтому объектное ожидание обычно выглядит строкой.
 * Расхождение — alert(): видно в deviceStatus.lastAlert / alertCount и в журнале.
 */
class Assert extends Device {

    shares = { label: 'Assert', verdict: 'idle', passed: 0, failed: 0, counts: {}, checks: [], expect: {} };

    checkOptions() {
        return {
            inputs: Rule.number().integer().min(1).max(64).default(4)
                .description('Линии наблюдения: in1..inN, каждая подключена к выходу проверяемого устройства'),
            label: Rule.string().default('Assert').maxLength(120)
                .description('Имя проверки в сообщениях (например Aggregate.normal)'),
            expect: Rule.object().default({})
                .description('Ожидание по линиям: { in1: [30,10] | { count: 3 } }'),
        };
    }

    inputs() {
        return {
            'in%d': Port.standard().dynamic(this.options.inputs)
                .description('Линия наблюдения за выходом проверяемого устройства'),
            gate: Port.standard()
                .description('Сверить по options.expect (например сигнал завершения прогона)'),
        };
    }

    outputs() {
        return {
            result: Port.standard().description('Итог прогона: { verdict, passed, failed, checks }'),
            fail: Port.standard().description('Каждое расхождение отдельно — можно завести на Informer'),
        };
    }

    actions() {
        return {
            check: Action.global().description('Сверить накопленное, продолжая накапливать'),
            verdict: Action.global().description('Сверить, подвести итог и обнулить накопленное'),
            seen: Action.global().description('Что накоплено по каждой линии'),
            expect: Action.global()
                .requirements({
                    expect: Rule.object().required()
                        .description('Ожидание по линиям: { in1: [30,10] | { count: 3 } }'),
                })
                .description('Задать ожидание следующей фазы прогона и обнулить накопленное'),
        };
    }

    onRegister() {
        this.shares.label = this.options.label;
        this.shares.expect = this.options.expect || {};
        this.liveExpect = null;
        this.seen = {};
        for (let i = 1; i <= this.options.inputs; i++) {
            const port = 'in' + i;
            this.seen[port] = [];
            this.addInputHandler(port, (data) => this.observe(port, data));
        }
    }

    observe(port, data) {
        this.seen[port].push(snapshot(data));
    }

    inputGate() {
        this.evaluate(false);
    }

    actionCheck() {
        return this.evaluate(false);
    }

    actionVerdict() {
        return this.evaluate(true);
    }

    actionSeen() {
        return { label: this.options.label, seen: this.seen };
    }

    actionExpect(data) {
        this.liveExpect = (data && data.expect) ? data.expect : {};
        this.shares.expect = this.liveExpect;
        for (const port of Object.keys(this.seen)) this.seen[port] = [];
        this.render();
        return { label: this.options.label, expect: this.liveExpect, reset: true };
    }

    evaluate(finalize) {
        const expect = this.liveExpect !== null ? this.liveExpect : (this.options.expect || {});
        const checks = [];
        const counts = {};

        for (const port of Object.keys(this.seen)) counts[port] = this.seen[port].length;

        for (const port of Object.keys(expect)) {
            const got = this.seen[port] || [];
            checks.push({ port, ok: this.match(expect[port], got), expected: expect[port], got });
        }

        const passed = checks.filter((c) => c.ok).length;
        const failed = checks.length - passed;

        this.shares.verdict = checks.length === 0 ? 'incomplete' : (failed ? 'fail' : 'ok');
        this.shares.passed = passed;
        this.shares.failed = failed;
        this.shares.counts = counts;
        this.shares.checks = checks;
        this.render();

        this.metric('assert.passed', passed);
        this.metric('assert.failed', failed);

        for (const c of checks.filter((c) => !c.ok)) {
            this.alert(`${this.options.label}: ${c.port} ожидалось ${util.inspect(c.expected)}, получено ${util.inspect(c.got)}`,
                { label: this.options.label, port: c.port });
            this.ports.output['fail'].push({ label: this.options.label, ...c });
        }

        if (finalize) {
            this.ports.output['result'].push({ label: this.options.label, verdict: this.shares.verdict, passed, failed, checks });
            for (const port of Object.keys(this.seen)) this.seen[port] = [];
        }

        return { label: this.options.label, verdict: this.shares.verdict, passed, failed, checks };
    }

    match(expected, got) {
        if (expected !== null && typeof expected === 'object' && !Array.isArray(expected)) {
            if (expected.count !== undefined) return got.length === expected.count;
            return false;
        }
        if (Array.isArray(expected)) {
            return expected.length === got.length && expected.every((e, i) => e === got[i]);
        }
        return got.length === 1 && got[0] === expected;
    }
}

module.exports = Assert;
