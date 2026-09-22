/**
 * 原生 JS 封装的 Ajax 工具类
 * 模仿 jQuery.ajax 的使用方式
 */
class Ajax {
    /**
     * 默认配置
     */
    static defaults = {
        url: '',
        method: 'GET',
        data: null,
        dataType: 'json',
        contentType: 'application/x-www-form-urlencoded',
        headers: {},
        timeout: 0,
        async: true,
        cache: true,
        crossDomain: false,
        xhrFields: {},
        beforeSend: null,
        success: null,
        error: null,
        complete: null
    };

    /**
     * 发起 Ajax 请求
     * @param {Object|string} url 请求地址或配置对象
     * @param {Object} options 请求配置
     * @returns {Promise} Promise 对象
     */
    static ajax(url, options = {}) {
        // 处理参数
        let config = {};
        if (typeof url === 'string') {
            config.url = url;
            Object.assign(config, options);
        } else {
            config = url;
        }

        // 合并默认配置
        config = { ...Ajax.defaults, ...config };

        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            
            // 请求方法大写
            config.method = config.method.toUpperCase();
            
            // 构建请求 URL
            let requestUrl = config.url;
            
            // 处理 GET 请求的数据
            if (config.method === 'GET' && config.data) {
                const queryString = Ajax.param(config.data);
                if (queryString) {
                    requestUrl += (requestUrl.includes('?') ? '&' : '?') + queryString;
                }
            }
            
            // 打开连接
            if (!config.crossDomain) {
                xhr.open(config.method, requestUrl, config.async);
            } else {
                // 处理跨域
                xhr.withCredentials = true;
                xhr.open(config.method, requestUrl, config.async);
            }
            
            // 设置超时
            if (config.timeout > 0) {
                xhr.timeout = config.timeout;
            }
            
            // 设置请求头
            if (config.contentType) {
                xhr.setRequestHeader('Content-Type', config.contentType);
            }
            
            // 设置自定义请求头
            Object.keys(config.headers).forEach(key => {
                xhr.setRequestHeader(key, config.headers[key]);
            });
            
            // 设置 xhrFields
            Object.keys(config.xhrFields).forEach(key => {
                xhr[key] = config.xhrFields[key];
            });
            
            // 缓存控制
            if (!config.cache && config.method === 'GET') {
                xhr.setRequestHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
                xhr.setRequestHeader('Pragma', 'no-cache');
                xhr.setRequestHeader('Expires', '0');
            }
            
            // 事件处理
            xhr.onload = function() {
                if (xhr.status >= 200 && xhr.status < 300) {
                    let responseData = xhr.responseText;
                    
                    // 根据 dataType 处理响应数据
                    try {
                        switch(config.dataType.toLowerCase()) {
                            case 'json':
                                if (responseData) {
                                    responseData = JSON.parse(responseData);
                                } else {
                                    responseData = null;
                                }
                                break;
                            case 'xml':
                                responseData = xhr.responseXML;
                                break;
                            case 'text':
                            default:
                                // responseData 已经是文本
                                break;
                        }
                    } catch (e) {
                        const error = new Error(`解析响应数据失败: ${e.message}`);
                        error.response = xhr;
                        error.status = xhr.status;
                        
                        if (config.error) {
                            config.error(xhr, error.status, error);
                        }
                        reject(error);
                        return;
                    }
                    
                    // 调用 success 回调
                    if (config.success) {
                        config.success(responseData, 'success', xhr);
                    }
                    
                    // 调用 complete 回调
                    if (config.complete) {
                        config.complete(xhr, 'success');
                    }
                    
                    resolve(responseData);
                } else {
                    const error = new Error(`请求失败: ${xhr.status} ${xhr.statusText}`);
                    error.status = xhr.status;
                    error.statusText = xhr.statusText;
                    error.response = xhr;
                    
                    if (config.error) {
                        config.error(xhr, error.status, error);
                    }
                    reject(error);
                }
            };
            
            xhr.onerror = function() {
                const error = new Error('网络错误');
                error.response = xhr;
                
                if (config.error) {
                    config.error(xhr, 'error', error);
                }
                
                if (config.complete) {
                    config.complete(xhr, 'error');
                }
                
                reject(error);
            };
            
            xhr.ontimeout = function() {
                const error = new Error('请求超时');
                error.response = xhr;
                
                if (config.error) {
                    config.error(xhr, 'timeout', error);
                }
                
                if (config.complete) {
                    config.complete(xhr, 'timeout');
                }
                
                reject(error);
            };
            
            xhr.onabort = function() {
                const error = new Error('请求被取消');
                error.response = xhr;
                
                if (config.error) {
                    config.error(xhr, 'abort', error);
                }
                
                if (config.complete) {
                    config.complete(xhr, 'abort');
                }
                
                reject(error);
            };
            
            // 发送请求前的回调
            if (config.beforeSend) {
                const result = config.beforeSend(xhr, config);
                if (result === false) {
                    xhr.abort();
                    reject(new Error('请求被 beforeSend 回调取消'));
                    return;
                }
            }
            
            // 发送请求
            let sendData = null;
            if (config.method !== 'GET' && config.data) {
                if (config.contentType.includes('application/json')) {
                    sendData = JSON.stringify(config.data);
                } else if (config.contentType.includes('application/x-www-form-urlencoded')) {
                    sendData = Ajax.param(config.data);
                } else if (config.data instanceof FormData) {
                    sendData = config.data;
                    xhr.setRequestHeader('Content-Type', null); // FormData 会自动设置
                } else if (config.data instanceof Blob) {
                    sendData = config.data;
                } else {
                    sendData = config.data;
                }
            }
            
            xhr.send(sendData);
        });
    }

    /**
     * GET 请求快捷方法
     * @param {string} url 请求地址
     * @param {Object} data 请求数据
     * @param {Function} success 成功回调
     * @param {string} dataType 响应数据类型
     * @returns {Promise} Promise 对象
     */
    static get(url, data = {}, success = null, dataType = 'json') {
        return Ajax.ajax({
            url,
            method: 'GET',
            data,
            dataType,
            success
        });
    }

    /**
     * POST 请求快捷方法
     * @param {string} url 请求地址
     * @param {Object} data 请求数据
     * @param {Function} success 成功回调
     * @param {string} dataType 响应数据类型
     * @returns {Promise} Promise 对象
     */
    static post(url, data = {}, success = null, dataType = 'json') {
        return Ajax.ajax({
            url,
            method: 'POST',
            data,
            dataType,
            success
        });
    }

    /**
     * PUT 请求快捷方法
     * @param {string} url 请求地址
     * @param {Object} data 请求数据
     * @param {Function} success 成功回调
     * @param {string} dataType 响应数据类型
     * @returns {Promise} Promise 对象
     */
    static put(url, data = {}, success = null, dataType = 'json') {
        return Ajax.ajax({
            url,
            method: 'PUT',
            data,
            dataType,
            success
        });
    }

    /**
     * DELETE 请求快捷方法
     * @param {string} url 请求地址
     * @param {Object} data 请求数据
     * @param {Function} success 成功回调
     * @param {string} dataType 响应数据类型
     * @returns {Promise} Promise 对象
     */
    static delete(url, data = {}, success = null, dataType = 'json') {
        return Ajax.ajax({
            url,
            method: 'DELETE',
            data,
            dataType,
            success
        });
    }

    /**
     * 将对象转换为 URL 查询字符串
     * @param {Object} data 要转换的对象
     * @returns {string} 查询字符串
     */
    static param(data) {
        if (typeof data === 'string') {
            return data;
        }
        
        if (data instanceof FormData || data instanceof URLSearchParams) {
            return new URLSearchParams(data).toString();
        }
        
        const params = new URLSearchParams();
        
        const addParam = (key, value) => {
            if (value === null || value === undefined) {
                params.append(key, '');
            } else if (typeof value === 'object' && !(value instanceof Date) && !(value instanceof File)) {
                // 处理嵌套对象
                Object.keys(value).forEach(subKey => {
                    addParam(`${key}[${subKey}]`, value[subKey]);
                });
            } else {
                params.append(key, value.toString());
            }
        };
        
        Object.keys(data).forEach(key => {
            addParam(key, data[key]);
        });
        
        return params.toString();
    }

    /**
     * 设置全局默认配置
     * @param {Object} options 默认配置
     */
    static setup(options = {}) {
        Object.assign(Ajax.defaults, options);
    }
}

// 全局挂载（可选）
if (typeof window !== 'undefined') {
    window.Ajax = Ajax;
}

// 如果需要像 jQuery 一样通过 $ 访问
if (typeof window !== 'undefined' && !window.$) {
    window.ajax = Ajax.ajax.bind(Ajax);
    window.$.ajax = Ajax.ajax.bind(Ajax);
    window.$.get = Ajax.get.bind(Ajax);
    window.$.post = Ajax.post.bind(Ajax);
    window.$.put = Ajax.put.bind(Ajax);
    window.$.delete = Ajax.delete.bind(Ajax);
    window.$.param = Ajax.param.bind(Ajax);
}