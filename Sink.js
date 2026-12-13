const { Device, Port, Rule, Action } = require("vrack2-core");
const snapshot = require("./snapshot");

/**
 * vrack2-test.Sink — приёмник значений для проверки устройств.
 *
 * Нужен потому, что многие устройства пушат на выход только если выход
 * подключён (`if (this.ports.output[x].connected) push(...)`). Без подключения
 * к приёмнику такой выход молчит, и «устройство не отдаёт ничего» неотличимо
 * от «устройство сломано». Sink подключается к любому числу выходов
 * проверяемого устройства, а его shares читаются через serviceDeviceShares.
 *
 * Хранится слепок, а не живой объект: примитивы (число/строка/буль/нуль) —
 * как есть, остальное — текстовое представление util.inspect (depth 2, без
 * ANSI). Живые ссылки на данные устройства ушли бы в Master при сериализации
 * shares и могут не сериализоваться вовсе (сокет, поток, циклические ссылки).
 *
 * Проверка через MCP:
 *  - serviceDevicePush   { service, device, port: 'in1', data }
 *  - serviceDeviceShares { service, device }      → shares.values[port] / count
 *  - serviceDeviceAction { service, device, action: 'clear', data: {} }
 */
class Sink extends Device {

    shares = { values: {}, count: 0 };

    checkOptions() {
        return {
            inputs: Rule.number().integer().min(1).max(64).default(8)
                .description('Количество входов: in1..inN'),
            limit: Rule.number().integer().min(1).max(1000).default(20)
                .description('Сколько последних значений хранить на каждом входе'),
        };
    }

    inputs() {
        return {
            'in%d': Port.standard().dynamic(this.options.inputs)
                .description('Вход для съёма значений с проверяемого устройства'),
        };
    }

    actions() {
        return {
            clear: Action.global().description('Забыть все накопленные значения'),
        };
    }

    onRegister() {
        for (let i = 1; i <= this.options.inputs; i++) {
            const port = 'in' + i;
            this.shares.values[port] = [];
            this.addInputHandler(port, (data) => this.capture(port, data));
        }
        this.render();
    }

    capture(port, data) {
        const buf = this.shares.values[port];
        buf.push(snapshot(data));
        if (buf.length > this.options.limit) {
            buf.shift();
        } else {
            this.shares.count++;
        }
        this.render();
    }

    actionClear() {
        for (const port of Object.keys(this.shares.values)) this.shares.values[port] = [];
        this.shares.count = 0;
        this.render();
        return { cleared: true };
    }
}

module.exports = Sink;
