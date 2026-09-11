class HttpClient {
  constructor(baseURL = '', headers = {}) {
    this.baseURL = baseURL;
    this.headers = headers;
    this.interceptors = {
      request: [],
      response: [],
    };
  }

  // 添加请求拦截器
  addRequestInterceptor(interceptor) {
    this.interceptors.request.push(interceptor);
  }

  // 添加响应拦截器
  addResponseInterceptor(interceptor) {
    this.interceptors.response.push(interceptor);
  }

  // 执行请求拦截器
  executeInterceptors(interceptors, config) {
    return interceptors.reduce((promise, interceptor) => {
      return promise.then(interceptor);
    }, Promise.resolve(config));
  }

  // 发起请求
  async request(config) {
    const { url, method = 'GET', data = null, headers = {}, ...options } = config;

    // 合并基础 URL 和路径
    const fullUrl = new URL(url, this.baseURL).href;

    // 合并默认头部和自定义头部
    const mergedHeaders = { ...this.headers, ...headers };

    // 处理请求体
    let body = null;
    if (data !== null && typeof data !== 'undefined') {
      if (method === 'GET' || method === 'HEAD') {
        const params = new URLSearchParams(data).toString();
        fullUrl += `?${params}`;
      } else {
        body = JSON.stringify(data);
        mergedHeaders['Content-Type'] = 'application/json';
      }
    }

    // 应用请求拦截器
    const finalConfig = await this.executeInterceptors(
      this.interceptors.request,
      { url: fullUrl, method, headers: mergedHeaders, body, ...options }
    );

    try {
      const response = await fetch(finalConfig.url, {
        method: finalConfig.method,
        headers: finalConfig.headers,
        body: finalConfig.body,
        ...finalConfig,
      });

      // 应用响应拦截器
      let responseData = await response.json();
      responseData = await this.executeInterceptors(
        this.interceptors.response,
        { response, data: responseData }
      );

      return responseData;
    } catch (error) {
      throw new Error(`请求失败: ${error.message}`);
    }
  }

  // GET 请求
  get(url, config = {}) {
    return this.request({ url, method: 'GET', ...config });
  }

  // POST 请求
  post(url, data, config = {}) {
    return this.request({ url, method: 'POST', data, ...config });
  }

  // PUT 请求
  put(url, data, config = {}) {
    return this.request({ url, method: 'PUT', data, ...config });
  }

  // DELETE 请求
  delete(url, config = {}) {
    return this.request({ url, method: 'DELETE', ...config });
  }
}

// 导出类以便在其他地方使用
export default HttpClient;