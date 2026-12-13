const util = require("util");

/**
 * Слепок пришедших по порту данных для наблюдения/сверки.
 *
 * Примитивы остаются примитивами (их удобно сверять с ожиданием), всё
 * остальное — текстовое представление: живые ссылки устройства на сокеты,
 * потоки и циклические структуры нельзя ни сериализовать в Master, ни
 * сравнить с ожиданием.
 *
 * Используется vrack2-test.Sink и vrack2-test.Assert.
 */
module.exports = function snapshot(data) {
    switch (typeof data) {
        case 'number':
        case 'string':
        case 'boolean':
            return data;
        case 'undefined':
            return '<undefined>';
        case 'object':
            if (data === null) return '<null>';
            // Buffer режем как текст целиком: util.inspect обрезает буфер на 100
            // байтах («... N more bytes»), а JSON-ответы устройств длиннее — и
            // сравнение в тестах стало бы невозможным
            if (Buffer.isBuffer(data)) {
                const text = data.toString('utf8');
                const printable = /^[\x20-\x7E\t\r\n]*$/;
                if (printable.test(text)) return text;
            }
            return util.inspect(data, { depth: 2, colors: false, breakLength: 120, maxStringLength: 200 });
        default:
            return `<${typeof data}>`;
    }
};
