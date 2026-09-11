// ==UserScript==
// @name       monkey_smp
// @namespace    http://tampermonkey.net/
// @version     v1.1
// @date       2025-01-21
// @description  try to take over the world!
// @author       You
// @match        http://localhost:3000/*
// @match        https://172.1.153.5:10008/*
// @match        https://172.1.1.124:10008/*
// @match        https://172.1.1.124:10009/*
// @match        *://*/*
// @grant        none
// ==/UserScript==

;(function () {
  // Your code here...
  let v6 = {
    stationCode: '44030000002000000001',
    stationIp: 'fc00:614:0:4500:0:1:1:182', // 93
    stationPort: 5081,
    stationChannel: '1',
    stationAuthType: 0,
    stationHeartbeat: 60,
    stationProtocolVersion: 0,
    stationSipTransType: 'udp',
    stationRegisterRsTime: 86400,
    stationEnable: 1,
    isHarmony: 1,
    harmonyPlatformIp: 'fc00:614:0:4500:0:1:1:121',
    harmonyPlatformPort: 1883
  }
  let v4 = {
    ...v6,
    harmonyPlatformIp: '172.1.1.121',
    stationIp: '172.1.1.93'
  }
  class HttpClient {
    constructor(baseURL = '', headers = {}) {
      this.baseURL = baseURL || ''
      this.headers = headers
      this.interceptors = {
        request: [],
        response: []
      }
    }

    // 添加请求拦截器
    addRequestInterceptor(interceptor) {
      this.interceptors.request.push(interceptor)
    }

    // 添加响应拦截器
    addResponseInterceptor(interceptor) {
      this.interceptors.response.push(interceptor)
    }

    // 执行请求拦截器
    executeInterceptors(interceptors, config) {
      return interceptors.reduce((promise, interceptor) => {
        return promise.then(interceptor)
      }, Promise.resolve(config))
    }

    // 发起请求
    async request(config) {
      const { url, method = 'GET', data = null, headers = {}, ...options } = config

      // 合并基础 URL 和路径
      const fullUrl = new URL(url, this.baseURL).href

      // 合并默认头部和自定义头部
      const mergedHeaders = { ...this.headers, ...headers }

      // 处理请求体
      let body = null
      if (data !== null && typeof data !== 'undefined') {
        if (method === 'GET' || method === 'HEAD') {
          const params = new URLSearchParams(data).toString()
          fullUrl += `?${params}`
        } else {
          body = JSON.stringify(data)
          mergedHeaders['Content-Type'] = 'application/json'
        }
      }

      // 应用请求拦截器
      const finalConfig = await this.executeInterceptors(this.interceptors.request, { url: fullUrl, method, headers: mergedHeaders, body, ...options })

      try {
        const response = await fetch(finalConfig.url, {
          method: finalConfig.method,
          headers: finalConfig.headers,
          body: finalConfig.body,
          ...finalConfig
        })

        // 应用响应拦截器
        let responseData = await response.json()
        responseData = await this.executeInterceptors(this.interceptors.response, { response, data: responseData })

        return responseData
      } catch (error) {
        throw new Error(`请求失败: ${error.message}`)
      }
    }

    // GET 请求
    get(url, config = {}) {
      return this.request({ url, method: 'GET', ...config })
    }

    // POST 请求
    post(url, data, config = {}) {
      return this.request({ url, method: 'POST', data, ...config })
    }

    // PUT 请求
    put(url, data, config = {}) {
      return this.request({ url, method: 'PUT', data, ...config })
    }

    // DELETE 请求
    delete(url, config = {}) {
      return this.request({ url, method: 'DELETE', ...config })
    }
  }
  class APIClient {
    constructor(gatewayIp = '') {
      if (gatewayIp && gatewayIp.startsWith('fc00:')) {
        gatewayIp = `[${gatewayIp}]`
      }
      this.gatewayIp = gatewayIp || location.hostname
      this.baseUrl = `https://${this.gatewayIp}:10000`
      this.cookie = ''
    }

    // 通用请求方法
    async _request(method, url, params = {}, isFormData = true) {
      const headers = {
        Cookie: this.cookie,
        'Content-Type': 'application/json'
      }

      if (isFormData) {
        headers['Content-Type'] = 'application/x-www-form-urlencoded'
      }
      let fullUrl = `${this.baseUrl}${url}`
      const options = {
        method,
        headers,
        body: isFormData ? new URLSearchParams(params) : JSON.stringify(params)
      }
      if (method === 'GET') {
        delete options.body
        fullUrl = `${this.baseUrl}${url}?${new URLSearchParams(params).toString()}`
      }

      const response = await fetch(`${fullUrl}`, options)

      // 更新 Cookie
      const newCookie = response.headers.get('set-cookie')
      if (newCookie) {
        this.cookie = newCookie.split(';')[0]
      }

      if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`)
      }
      return response
    }
    async _post(url, params = {}, isFormData = true) {
      return await this._request('POST', url, params, isFormData)
    }
    async _get(url, params = {}, isFormData = true) {
      return await this._request('GET', url, params, isFormData)
    }
    /**
     * 登录认证
     * @param {string} user - 用户名
     * @param {string} pass - 密码
     */
    async login(user, pass) {
      return this._post('/session_login.cgi', {
        save: '0',
        page: '/',
        user,
        pass
      })
    }

    /**
     * 设备重启
     */
    async reboot() {
      return this._get('/services/reboot.cgi')
    }

    /**
     * 配置部署模式
     * @param {object} config - 部署模式配置
     */
    async setDeploymentMode(config) {
      return this._post('/save_fieldset.cgi', {
        filename: '/etc/net.conf',
        line: '',
        formtype: '2',
        script_name: '/net/dispose.cgi',
        ...config
      })
    }

    /**
     * 配置DHCP
     * @param {object} dhcpConfig - DHCP配置参数
     */
    async configureDHCP(dhcpConfig) {
      if (!dhcpConfig) {
        if (this.gatewayIp.startsWith('fc00:')) {
          dhcpConfig = {
            IPV6_NETMASK: 123,
            ETH1ADDR_LOW: this.gatewayIp.slice(0, -1) + '3',
            ETH1ADDR_HIGH: this.gatewayIp.slice(0, -2) + '1f'
          }
        } else {
          let tmp = this.gatewayIp.replace(/\d+$/, '')
          let t = +this.gatewayIp.split('.').at(-1)
          dhcpConfig = {
            IPV4_NETMASK: 27, // 28 ?
            ETH1ADDR_LOW: tmp + (t + 2),
            ETH1ADDR_HIGH: tmp + (t + 31)
          }
        }
      }
      return this._post('/save_fieldset.cgi', {
        filename: '/etc/sysconfig/dhcp',
        line: '',
        formtype: '0',
        script_name: '/net/dhcp.cgi',
        p_dhcp_up: '0',
        ...dhcpConfig
      })
    }

    /**
     * 配置WAN1接口
     * @param {object} wanConfig - WAN口配置参数
     */
    async configureWAN1(wanConfig) {
      return this._post('/save_fieldset.cgi', {
        filename: '/etc/sysconfig/wan1.conf',
        line: '',
        formtype: '2',
        script_name: '/net/dispose.cgi',
        type: 'static',
        ...wanConfig
      })
    }

    /**
     * 配置静态路由
     * @param {object} routeConfig - 路由配置参数
     */
    async configureStaticRoute(routeConfig) {
      return this._post('/serviceConnector.cgi', {
        page: '1',
        rp: '25',
        sortname: '',
        sortorder: '',
        qtype: '',
        qop: 'edit',
        filename: '',
        line: 'add',
        formtype: '2',
        script_name: '/net/static_route.cgi',
        ...routeConfig
      })
    }
    // 配置即插即用
    async configurePlug(routeConfig) {
      return this._post('/save_fieldset.cgi', {
        filename: '/etc/sysconfig/plug_camera.conf',
        line: '',
        formtype: '0',
        script_name: '/app/plug_camera.cgi',
        biandian: 1,
        start: 1,
        url: this.gatewayIp.startsWith('181.')
          ? 'https://172.1.1.124:10008'
          : this.gatewayIp.startsWith('[fc00')
          ? 'https://[fc00:614:0:4500:f:0:1:5]:10008'
          : 'https://172.1.153.5:10008',
        bindlan: this.gatewayIp.includes(':') ? 0 : 1,
        gb28181_auth: 1,
        id: this.gatewayIp.slice(1, -1),
        username: 'longfei',
        password: 'NW*pwd2024',
        // room_id:'',
        // room_name:'',
        ...routeConfig
      })
    }
  }
  setTimeout(() => _f.init(), 500)
  window._f = {
    sdks: [],
    HttpClient,
    APIClient,
    // simulateTyping 模拟字符输入
    simulateTyping(element, text) {
      element.focus()
      text.split('').forEach((char, index) => {
        setTimeout(() => {
          element.value += char
          element.dispatchEvent(new Event('input', { bubbles: true }))
          if (index === text.length - 1) {
            element.dispatchEvent(new Event('change', { bubbles: true }))
            // 自动提交表单
            // document.querySelector('form').submit();
          }
        }, index * 30)
      })
    },
    // init 初始化输入账号,密码
    init() {
      if (location.port === '8443') {
        $('#LoginName').val('admin')
        $('#LoginPwd').val('super123')
        $('.page-header-bar_ivs')
          .on('click', function () {
            _f.setNvrGb()
          })
          .on('dblclick', function () {
            let gb = prompt('请输入国标后6位序号')
            if (/\d+/.test(gb)) {
              _f.setNvrGb(gb)
            }
          })
      } else if (location.port === '10000') {
        document.querySelector('#LoginName').value = 'admin'
        document.querySelector('#password').value = 'NW*pwd2024'
      } else if (location.port === '10009' && location.pathname === '/login') {
        this.simulateTyping(document.querySelector('.el-input__inner'), '18928712603')
        this.simulateTyping(document.querySelector('.el-input__inner[type="password"]'), 'NW*pwd2024')
      } else if (
        (location.hostname.startsWith('[fc00:c314:10:1:3') || location.hostname.startsWith('180.') || location.hostname.startsWith('181.')) &&
        location.protocol === 'https:'
      ) {
        function fundReact(dom) {
          return Object.keys(dom).find(i => i.startsWith('__reactInternal'))
        }
        const observer = new MutationObserver(mutations => {
          if (document.forms[0] || document.querySelectorAll('.ant-input').length || document.querySelectorAll('.anyway-input-content').length) {
            console.log('自动填充账号密码,', document.forms[0]?.elements)
            if (document.querySelectorAll('.ant-input').length) {
              let key = fundReact(document.querySelectorAll('.ant-input')[0])
              let user = document.querySelectorAll('.ant-input')[0][key].memoizedProps
              let pass = document.querySelectorAll('.ant-input')[1][key].memoizedProps
              user.onChange({ target: { value: 'admin' } })
              pass.onChange({ target: { value: 'effw@1234' } })
            } else if (document.querySelectorAll('.anyway-input-content').length) {
              this.simulateTyping(document.querySelector('.anyway-input-content'), 'admin')
              this.simulateTyping(document.querySelector('.anyway-input-content[type="password"]'), 'effw@1234')
            } else if (document.forms[0].elements.length >= 2) {
              this.simulateTyping(document.forms[0].elements[0], 'admin')
              this.simulateTyping(document.forms[0].elements[1], 'effw@1234')
            }
            observer.disconnect()
          }
        })
        observer.observe(document.body, {
          childList: true,
          subtree: true
        })
      }
      if (location.hostname === '172.1.153.5' || location.hostname === '[fc00:614:0:4500:f:0:1:5]' || location.hostname === '172.1.1.124') {
        _a.$http.get('/ipMacManage/ip/getAllSdkIp').then(r => (this.sdks = r.data))
      }
    },
    // 更新版本信息
    updateInfo() {
      let arr = _k.selectedRows.length ? _k.selectedRows : _k.listData //.filter(i => i.manufacturer.includes("SANTACHI"))
      Promise.allSettled(
        arr.map(i => fetchTimeout(`https://${i.cameraIp.includes(':') ? '[' + i.cameraIp + ']' : i.cameraIp}/HSAPI/V1/system/info`, {}, 2000).then(r => r.text()))
      ).then(res => {
        let ips = arr.map(i => i.cameraIp)
        let results = res.map((itm, i) => {
          if (itm.status === 'fulfilled') {
            return JSON.parse(itm.value.slice(0, itm.value.lastIndexOf('}') + 1))
          } else {
            ips[i] += ' fail'
            return {}
          }
        })
        console.log('results:', ips)
        results.forEach((result, i) => {
          let d = result.data || '',
            putData = { id: arr[i].id }
          if (!d.FirmwareVersion || arr[i].devVersion === d.FirmwareVersion) {
            return
          }
          console.log('更新:', ips[i])
          putData.manufacturer = d.Manufacturer || ''
          putData.harmonyAuth = d.HarmonyAuth || ''
          putData.channelNum = d.ChannelNum || 1
          putData.devVersion = d.FirmwareVersion || ''
          putData.cameraType = d.DeviceType ?? 2
          d.MAC && (putData.cameraMac = d.MAC.toLowerCase())
          putData.activatePwd = d.Activated === 'true' || d.Activated === true ? 'effw@1234' : ''
          _a.$http.put('/kilo/camera', putData)
        })
      })
    },
    // 恢复密码
    resetPwd() {
      let { cameraIp, cameraPwd, id } = (_k.selectedRows.length ? _k.selectedRows : _k.listData)[0]
      _a.$http
        .put('/kilo/camera/changeCameraPwd', {
          id,
          cameraIp,
          cameraPwd: 'effw@1234',
          cameraOldPwd: cameraPwd
        })
        .then(r => {
          if (r.code === 200) {
            _a.$message.success('密码修改成功')
          }
        })
    },
    // 跳转网关
    toGatewayIp(ip) {
      if (!ip) {
        ip = (_k.selectedRows.length ? _k.selectedRows : _k.listData)[0].gatewayDevIp
      }
      if (ip.includes(':')) {
        ip = `[${ip}]`
      }
      window.open(`https://${ip}:10000`, '_blank')
    },
    // 检测所有设备掉线在线情况
    async batchOfflineCheck(gates) {
      let arr = await _a.$http
        .post('/test/sql', { sql: 'select camera_ip as cameraIp, id, state,camera_type as cameraType, gateway_dev_ip as gatewayDevIp from kilo_camera where state=7 or state=4' })
        .then(r => r.data)
      if (gates) {
        // camera_type!=0 | camera_type=1 or camera_type=2
        arr = arr.filter(i => !gates.includes(i.gatewayDevIp))
      }
      for (let i = 0; i < arr.length; i += 50) {
        let batchData = arr.slice(i, i + 50)
        await Promise.allSettled(batchData.map(i => _a.$http.get(`/kilo/camera/online?id=${i.id}&cameraIp=${i.cameraIp}&state=${i.state}&cameraType=${i.cameraType}`)))
      }
    },
    // 检测所有摄像头NVR在线情况
    async batchOnline(arr, size = 100) {
      if (!arr) {
        // camera_type!=0 | camera_type=1 or camera_type=2
        arr = await _a.$http.post('/test/sql', { sql: 'select camera_ip as cameraIp, id, state,camera_type as cameraType from kilo_camera' }).then(r => r.data)
      }
      for (let i = 0; i < arr.length; i += size) {
        let batchData = arr.slice(i, i + size)
        await Promise.allSettled(batchData.map(i => _a.$http.get(`/kilo/camera/online?id=${i.id}&cameraIp=${i.cameraIp}&state=${i.state}&cameraType=${i.cameraType}`)))
      }
    },
    // 检测所有华为nvr在线情况
    async batchNvrOnline(arr, size = 100) {
      if (!arr) {
        // camera_type!=0 | camera_type=1 or camera_type=2
        arr = await _a.$http.post('/test/sql', { sql: 'select camera_ip as cameraIp, id, state from kilo_camera where camera_type=0' }).then(r => r.data)
      }
      for (let i = 0; i < arr.length; i += size) {
        let batchData = arr.slice(i, i + size)
        await Promise.allSettled(batchData.map(i => _a.$http.get(`/kilo/camera/online?id=${i.id}&cameraIp=${i.cameraIp}&state=${i.state}&cameraType=0`)))
      }
    },
    // 查询数据库连接池
    getPool() {
      _a.$http.post('/test/sql', { sql: 'show status where Variable_name="Threads_connected"' }).then(r => console.log('最大连接数10:', r.data[0]))
    },
    // 比对ip相同与国标不同的数据
    searchIpAndGb(arr) {
      let sql = ''
      if (arr[0]?.length > 1) {
        // [[ip,gb]]
        sql = arr.map(i => `(camera_ip='${i[0]}' AND to_station_code!='${i[1]}')`).join(' OR ')
      } else if (arr[0]?.length == 1) {
        // ['ip gb',..]
        sql = arr.map(i => `(camera_ip='${i.split(' ')[0]}' AND to_station_code!='${i.split(' ')[1]}')`).join(' OR ')
      } else if (arr[0].cameraIp) {
        // [{cameraIp,toStationCode},..]
        sql = arr.map(i => `(camera_ip='${i.cameraIp}' AND to_station_code!='${i.toStationCode}')`).join(' OR ')
      }
      _a.$http
        .post('/test/sql', { sql: `select camera_ip,to_station_code from kilo_camera where ${sql}` })
        .then(r => console.log(r.data.map(i => i.camera_ip + ' ' + i.to_station_code)))
    },
    // 将IP地址转换为实际的网关地址
    convertToGateway(ip) {
      // 有可能间隔16 [1, 17, 33, 49, 65, 81, 97, 113, 129, 145, 161, 177, 193, 209, 225, 241]
      // const gatewayEndings = [1, 17, 33, 49, 65, 81, 97, 113, 129, 145, 161, 177, 193, 209, 225, 241]
      const gatewayEndings = [1, 33, 65, 97, 129, 161, 193, 225]
      // 查找第一个大于或等于给定数字的网关地址结尾
      function findNextGateway(lastPart) {
        let previousEnding = null
        for (const ending of gatewayEndings) {
          if (ending < lastPart) {
            previousEnding = ending
          } else {
            break
          }
        }
        // 如果没有找到更小的网关地址，返回第一个网关地址
        return previousEnding !== null ? previousEnding : gatewayEndings[0]
      }
      // 将IP地址按点分割，获取最后一部分
      const parts = ip.split('.')
      const lastPart = parseInt(parts.pop(), 10)
      // 找到第一个大于或等于最后一部分的网关地址结尾
      const nextEnding = findNextGateway(lastPart)
      // 替换最后一部分为找到的网关地址结尾
      parts.push(nextEnding.toString())
      // 返回新的IP地址
      return parts.join('.')
    },
    // 查询华为nvr重复国标,依次累加,计算未使用国标,可向前,向后查,或跳过多少序号查; 如果勾选列表 进行更新
    async getUnuseNvrGb(gb, num = 8, start = 1) {
      let nvr = _k.selectedRows.length ? _k.selectedRows[0] : _k.listData.filter(i => i.cameraType === 0)[0]
      if (!gb) {
        gb = nvr.gbCode
      } else if (typeof gb === 'number') {
        gb += ''
      }
      let _gb = +gb.slice(-6)
      gb.length < 20 && (gb = '44030101001182' + gb.slice(-6).padStart(6, '0'))
      if (num < 0) {
        _gb = _gb - Math.abs(num) - 1
      }
      let arr = Array.from({ length: Math.abs(num) }, (_, i) => gb.slice(0, -6) + (_gb + i + start).toString().padStart(6, '0'))
      num < 0 && arr.reverse()
      console.log('arr:', arr)
      for (let g of arr) {
        let r = await _a.$http.get('/kilo/camera/list?gbCode=' + g)
        if (r.total === 0) {
          console.log('未用国标:', +g.slice(-6))
          if (_k.selectedRows.length) {
            let url = `https://${nvr.cameraIp.includes(':') ? '[' + nvr.cameraIp + ']' : nvr.cameraIp}:8443`
            console.log('修改nvr ip:', url)
            _a.$http
              .put('/kilo/camera', {
                id: nvr.id,
                gatewayDevIp: nvr.gatewayDevIp,
                cameraName: 'NVR-' + +g.slice(-6),
                gbCode: g,
                toStationCode: g.replace(/(\d{13})\d/, '$19')
              })
              .then(_ => nvr.state === 6 && window.open(url, '_blank'))
            // _a.$http.get('/kilo/camera/list?cameraIp=' + nvr.cameraIp).then(res => {})
          }
          break
        }
      }
    },
    // 更新nvr的国标
    updateNvrGb(num) {
      let row = (_k.selectedRows.length ? _k.selectedRows : _k.listData).filter(i => i.cameraType === 0)[0]
      num += ''
      let gb = '44030101001182' + num.padStart(6, '0')
      _a.$http.get('/kilo/camera/list?gbCode=' + gb).then(res => {
        // let url = `https://${row.cameraIp.includes(':') ? '[' + row.cameraIp + ']' : row.cameraIp}:8443`
        // console.log('修改nvr ip:', url)
        if (res.total > 0) {
          _a.$message.error('该国标已存在')
          return false
        }
        _a.$http.put('/kilo/camera', {
          id: row.id,
          // gatewayDevIp: row.gatewayDevIp,
          cameraName: 'NVR-' + +gb.slice(-6),
          gbCode: gb,
          toStationCode: gb.replace(/(\d{13})\d/, '$19')
        })
        // .then(_ => row.state === 6 && window.open(url, '_blank'))
      })
    },
    // 检查网关在线
    async gatewayOnline(arr) {
      arr = arr || (_k.selectedRows.length ? _k.selectedRows : _k.listData).map(i => i.gatewayDevIp)
      typeof arr === 'string' && (arr = arr.split('\n'))
      arr = [...new Set(arr)]
      let size = 50,
        online = [],
        offline = []
      for (let i = 0; i < arr.length; i += size) {
        let batchData = arr.slice(i, i + size)
        // await Promise.allSettled(batchData.map(i => _a.$http.get(`/kilo/camera/online?id=${i.id}&cameraIp=${i.cameraIp}&state=${i.state}&cameraType=0`)))
        await Promise.allSettled(batchData.map(i => _a.$http.get('/ipMacManage/ip/online?ip=' + i))).then(r => {
          r.forEach(i => {
            if (i.status === 'fulfilled' && i.value?.code === 200) {
              online.push(i.value.ip)
            } else {
              offline.push(i.value.ip)
            }
          })
        })
      }
      console.log('网关在线:', online)
      console.log('网关离线:', offline)
    },
    // 从网关地址管理更新查询 防区进行更新
    updateRoom() {
      let arr = _k.selectedRows.length ? _k.selectedRows : _k.listData
      Promise.allSettled(
        arr.map(i =>
          _a.$http.get('/ipMacManage/ip?ip=' + i.gatewayDevIp).then(r => {
            if (r.total === 1 && r.data[0].room_num) {
              let { room_num: roomNum, room_name, line, district } = r.data[0]
              return _a.$http.put('/kilo/camera', {
                id: i.id,
                roomNum,
                roomName: `${line}/${room_name}`,
                district
              })
            } else {
              return 0
            }
          })
        )
      )
    },
    // 在华为nvr设置页面更新国标
    setNvrGb(gb) {
      if (location.port !== '8443') {
        alert('请打开nvr国标设置页面')
        return
      }
      let iframe = $('#mainIframe')[0]?.contentDocument || document
      if (!gb) {
        $('#LocalDomaincode', iframe).prop('readonly', false)
        $('#interconnectDomainCode', iframe).prop('disabled', false)
        return
      }
      let _gb = $('#LocalDomaincode', iframe).val()
      $('#LocalDomaincode', iframe)
        .attr('readonly', false)
        .val(_gb.slice(0, -6) + gb.toString().padStart(6, '0'))
      $('#save28181', iframe).trigger('click')
      // checkEditExDomainInfo('1')
    },
    // 过滤华为与深港nvr,摄像头数量:null,更新nvr防区与摄像头数量等
    async updateNvr() {
      let upArr = (_k.selectedRows.length ? _k.selectedRows : _k.listData).filter(i => i.cameraType === 0 || i.cameraType === 3)
      // let gates = upArr.map(i => i.gatewayDevIp)
      Promise.all(
        upArr.map(row =>
          _a.$http.get('/kilo/camera/list?pageSize=30&gatewayDevIp=' + row.gatewayDevIp).then(r => {
            if (r.code === 200) {
              let data = {}
              if (!row.roomName || !row.roomNum) {
                let t = r.rows.find(i => i.roomName && i.roomNum) || {}
                data.roomName = t.roomName || ''
                data.roomNum = t.roomNum || ''
                data.district = t.district || ''
                data.gatewayDevIp = t.gatewayDevIp
                data.id = row.id
              }
              let succ = r.rows.filter(i => i.state === 5 && i.cameraType !== 3).length
              let cameraNum = succ === r.rows.length - 1 ? succ : succ + '/' + (r.rows.length - 1)
              if (!row.cameraNum || row.cameraNum !== cameraNum) {
                data.id = row.id
                data.gatewayDevIp = row.gatewayDevIp
                data.cameraNum = cameraNum
              }
              if (Object.keys(data).length) {
                _a.$http.put('/kilo/camera', data)
                // updateList = true
              }
            }
          })
        )
      )
    },
    // 威胜升级
    async wsUpgrade() {
      const [fileHandle] = await window.showOpenFilePicker()
      const file = await fileHandle.getFile()
      console.log('filename:', file.name)
      // const content = await file.text();
      const formData = new FormData()
      const arrayBuffer = await file.arrayBuffer()
      formData.append('file', new Blob([arrayBuffer]), file.name)
      // formData.append('file', file, file.name)
      const res = await fetch('/RPC2_Upgrade', {
        method: 'POST',
        // headers: {
        //  'Content-Type': 'application/octet-stream'
        // },
        body: formData
      })
      if (!res.ok) {
        throw new Error(`upload failed with status ${res.status}`)
      }
      const result = await res.json()
    },
    // 保存错误日志需要是utf-8格式，分析 查询失败与重复上报ip
    async analysisError() {
      const [fileHandle] = await window.showOpenFilePicker()
      const file = await fileHandle.getFile()
      // const content = await file.text();
      const arrayBuffer = await file.arrayBuffer()

      // 使用 TextDecoder 显式指定编码为 UTF-8
      const decoder = new TextDecoder('utf-8')
      let content = decoder.decode(arrayBuffer)
      if (content.charCodeAt(0) === 0xfeff) {
        content = content.slice(1)
      }
      // console.log('content:', content.slice(0, 2000))
      // Step 2: 定义正则表达式来匹配 "查询失败: " 后面跟随 IP 地址的行
      const regex = /查询失败 (.+)/g
      let matches = [...content.matchAll(regex)]

      // Step 3: 提取 IP 地址并去重
      let ips = [...new Set(matches.map(match => match[1]))]

      // Step 4: 打印结果
      console.log('查询失败:', ips)
      const regex2 = /变电重复上报摄像头2: (.+) 已存在/g
      let matches2 = [...content.matchAll(regex2)]

      let ips2 = [...new Set(matches2.map(match => match[1]))]
      console.log('重复上报:', ips2)
    },
    // 获取准入国标列表，与实际列表对比，找出查询失败国标和列表多余国标 cat /tmp/sip_plug_pwfile
    gbList(str) {
      let gbs = str
        .split('\n')
        .map(i => i.split(' ')[0])
        .sort()
      console.log('gb列表:', gbs)
      let arr = (_k.selectedRows.length ? _k.selectedRows : _k.listData).map(i => i.gbCode)
      console.log(
        '查询失败国标:',
        gbs.filter(itm => !arr.includes(itm))
      )
      console.log(
        '列表多余国标:',
        arr.filter(itm => !gbs.includes(itm))
      )
    },
    // 获取准入dhcp列表，与上报列表对比，找出未上报和多余数据 cat /var/log/dhcpd.leases
    dhcpList(str) {
      let ips = str
        .split('\n')
        .filter(itm => (itm.includes(' * ') || itm.includes(' AJ') || itm.includes(' AL') || itm.includes(' AH') || itm.includes(' DFS')) && !itm.startsWith('duid '))
        .map(i => i.split(' ')[2])
        .sort()
      console.log('dhcp列表:', ips)
      let arr = (_k.selectedRows.length ? _k.selectedRows : _k.listData).map(i => i.cameraIp)
      console.log(
        '未上报:',
        ips.filter(itm => !arr.includes(itm))
      )
      console.log(
        '已离线或多余数据:',
        arr.filter(itm => !ips.includes(itm))
      )
    },
    // 对比连接缓存 ip -6 neigh | grep fc00:c314,ip neigh | grep 18
    neighList(str) {
      let ips = str
        .split('\n')
        .filter(itm => !itm.includes(' FAILED'))
        .map(i => i.split(' ')[0])
        .sort()
      console.log('neigh列表:', ips)
      let arr = (_k.selectedRows.length ? _k.selectedRows : _k.listData).map(i => i.cameraIp)
      console.log(
        '未上报:',
        ips.filter(itm => !arr.includes(itm))
      )
      console.log(
        '已离线或多余数据:',
        arr.filter(itm => !ips.includes(itm))
      )
    },
    // 用多个密码对返回401摄像头进行设置
    async test401() {
      let pass = ['MMind@12', 'effw@124', 'effw@123', 'effw@1234', 'Admin#123', 'gb123456', 'A1234567']
      let arr = _k.selectedRows.length ? _k.selectedRows : _k.listData.filter(i => i.failMsg.includes('401'))
      arr.map(async itm => {
        let success = false
        for (let i of pass) {
          let res = await _a.$http.put('/kilo/camera/system/config', [{ ...itm, cameraPwd: i, activatePwd: i }])
          if (res.code === 200) {
            success = i
            _a.$message.success('配置成功')
            break
          }
        }
        if (success) {
          _a.$http.put('/kilo/camera', { id: itm.id, cameraPwd: success, activatePwd: success })
          return success
        } else {
          _a.$message.error('配置失败')
        }
      })
    },
    // 使用5.3接口批量更新厂商版本信息
    batchUpdateInfo(arr) {
      arr = (arr || (_k.selectedRows.length ? _k.selectedRows : _k.listData).filter(i => i.state !== 4 && i.state !== 7)).map(i => ({ id: i.id, cameraIp: i.cameraIp })) // && i.devVersion === 'V5.8.10'
      Promise.allSettled(
        arr.map(i => _a.$http.get('/kilo/camera/info', { params: i })) //, timeout: 5000
      ).then(r => {
        let ips = arr.map(i => i.cameraIp),
          res = { succ: [], fail: [] }
        let succ = r.filter((itm, i) => {
          if (itm.status === 'fulfilled' && itm?.value?.code === 200) {
            res.succ.push(ips[i])
            return true
          } else {
            res.fail.push(ips[i])
            // ips[i] = ips[i] + ' 失败'
            return false
          }
        })
        console.log('res:', ips)
        _a.$message.success(`更新成功${succ.length}条,失败${r.length - succ.length}条`)
        succ.length && _k.fetchList()
      })
      // upArr.forEach(i => _a.$http.get('/kilo/camera/info', { params: i, timeout: 10000 }).then(r => console.log(r.data)))
    },
    // 去掉数组重复数据
    uniqueArr(str) {
      if (Array.isArray(str)) {
        console.log([...new Set(str)])
      } else if (typeof str === 'string') {
        console.log([...new Set(str.split('\n'))])
      }
    },
    // 以网关去重
    uniqueGateway(arr, key = 'gatewayDevIp') {
      if (!arr) {
        arr = _k.selectedRows.length ? _k.selectedRows : _k.listData
      }
      return Array.from(new Map(arr.map(item => [item[key], item])).values())
    },
    // 查看分组数量
    async showGroupNum(name = 'manufacturer') {
      let res = await _a.$http.post('/test/sql', { sql: `select ${name}, count(0) as num from kilo_camera group by ${name}` })
      console.log('结果:', res.data)
      // console.table(res.data)
    },
    // 将威胜厂商是biandian的改成General
    updateGeneral() {
      _a.$http.post('/test/sql', {
        sql: 'update kilo_camera set manufacturer="NWKJ-GPG1163-IPC-SD" where dev_version="DianhongOS-1.0.0-General-SD_V3.201.0000003.0" and manufacturer="biandian"'
      })
      // _a.$http.post('/test/sql', { sql: 'update kilo_camera set manufacturer="NWKJ-GPG1163-IPC-SC",camera_type=1 where manufacturer="General" and dev_version like "3.146%"'})
      // _a.$http.post('/test/sql', { sql: 'update kilo_camera set camera_type=1 where dev_version="SDC 12.0.RC1.SPC1"'})
      // _a.$http.post('/test/sql', { sql: 'update kilo_camera set manufacturer="WFPM-IHDG-DL" where manufacturer="Willfar-WFPM-IHDG-DL"'})
      // _a.$http.post('/test/sql', { sql: 'update kilo_camera set dev_version=replace(dev_version, "DianhongOS-1.0.0-General-SD_","") where dev_version like "DianhongOS-1.0.0-General-SD_%"'})
      //_a.$http.post('/test/sql', { sql: 'update kilo_camera set dev_version=replace(dev_version, "DianhongOS-1.0.0-NWKJ-SD_","") where dev_version like "DianhongOS-1.0.0-NWKJ-SD_%"'})
      //_a.$http.post('/test/sql', { sql: 'update kilo_camera set dev_version="V5.8.9" where dev_version="V5.8.10"'})
    },

    // 将配置成功的失败信息置空
    cleanFailMsg() {
      _a.$http.post('/test/sql', { sql: `update kilo_camera set fail_msg="" where state=5 and fail_msg!=""` })
    },
    // 批量同步指定的摄像头ip
    syncCameraIp(str) {
      function snakeToCamel(data) {
        const camelCaseRow = {}
        for (const key in data) {
          const camelCaseKey = key.replace(/_([a-z])/g, (match, group) => group.toUpperCase())
          camelCaseRow[camelCaseKey] = data[key]
        }
        return camelCaseRow
      }
      // 发送单个带有超时设置的请求
      async function fetchWithTimeout(data) {
        try {
          const response = await _a.$http.post('/kilo/camera/syncCamera', data, { timeout: 8000 })
          return { status: 'fulfilled', value: response.data }
        } catch (error) {
          return { status: 'rejected', reason: error.message }
        }
      }
      // 控制并发请求数量并发送请求
      async function sendBatchRequests(datas, concurrency = 50) {
        const results = []
        let index = 0
        // 创建一个函数来处理单个请求
        const processNext = async () => {
          while (index < datas.length) {
            const url = datas[index++]
            const result = await fetchWithTimeout(url)
            results.push(result)

            // 如果结果数量等于URL数量，结束处理
            if (results.length >= datas.length) {
              return
            }
          }
        }
        // 创建并发数目的Promise
        const promises = Array.from({ length: concurrency }, processNext)
        // 等待所有并发请求完成
        await Promise.all(promises)
        return results
      }

      let arr = (typeof str === 'string' ? str.split('\n') : str).map(i => `'${i}'`).join(',')
      _a.$http.post('/test/sql', { sql: `select * from kilo_camera where camera_ip in (${arr})` }).then(async r => {
        let syncData = r.data.map(snakeToCamel)
        console.log(
          'syncCamera:',
          syncData.map(i => i.cameraIp)
        )
        // r.data.map(data => Object.fromEntries(Object.entries(data).map(([key, value]) => key.replace(/_([a-z])/g, (_,letter) => letter.toUpperCase())))
        // sendBatchRequests(syncData).then(console.log)
        let size = 50
        for (let i = 0; i < syncData.length; i += size) {
          let batchData = syncData.slice(i, i + size).filter(i => i.state !== 4 && i.state !== 7)
          await Promise.allSettled(batchData.map(i => _a.$http.post('/kilo/camera/syncCamera', i)))
        }
        /* Promise.all(syncData.map(i => _a.$http.post('/kilo/camera/syncCamera', i))).then(res => {
          let len = res.filter(i => i.code === 200).length
          if (len === syncData.length) {
            _a.$message.success('同步成功')
          } else {
            _a.$message.warning(`同步成功${len}条,失败${syncData.length - len}条`)
          }
        }) */
      })
    },
    // 将harmony_auth的默认值置空
    // 检测配置成功的ip
    searchOnline(str) {
      let arr = (typeof str === 'string' ? str.split('\n') : str).map(i => `'${i}'`).join(',')
      _a.$http.post('/test/sql', { sql: `select camera_ip from kilo_camera where state=5 and camera_ip in (${arr})` }).then(r => console.log(r.data.map(i => i.camera_ip)))
    },
    // 检测在摄像头列表的ip
    searchInList(str) {
      let arr = (typeof str === 'string' ? str.split('\n') : str).map(i => `'${i}'`).join(',')
      _a.$http.post('/test/sql', { sql: `select camera_ip from kilo_camera where camera_ip in (${arr})` }).then(r => console.log(r.data.map(i => i.camera_ip)))
    },
    // 检测在摄像头列表的mac
    searchMacInList(str) {
      let arr = (typeof str === 'string' ? str.split('\n') : str).map(i => `'${i}'`).join(',')
      _a.$http
        .post('/test/sql', { sql: `select id,camera_ip,camera_type from kilo_camera where camera_mac in (${arr})` })
        .then(r => console.log(r.data.filter(i => i.camera_type !== 3)))
    },
    // 更新摄像头名称
    async updateCameraName(arr) {
      arr = arr || (_k.selectedRows.length ? _k.selectedRows : _k.listData).filter(i => i.cameraType !== 0)
      arr.map(i => {
        let data = {
          cameraName: `${i.roomName.split('/')[1].slice(0, 25)}${+i.gbCode.slice(14)}-${i.cameraIp.split(/\.|:/).at(-1)}`,
          id: i.id
        }
        _a.$http.put('/kilo/camera', data)
      })
    },
    // 添加摄像头数量
    async updateCameraNum(arr) {
      typeof arr === 'string' && (arr = arr.split('\n'))
      arr =
        arr ||
        (_k.selectedRows.length ? _k.selectedRows : _k.listData)
          .filter(i => (i.cameraType === 0 || i.cameraType === 3) && (!i.cameraNum || i.cameraNum.includes('/')))
          .map(i => i.gatewayDevIp)
      arr = [...new Set(arr)]
      let data = {}
      //Promise.allSettled(
      arr.map(i =>
        _a.$http.get('/kilo/camera/list?pageSize=30&gatewayDevIp=' + i).then(({ rows }) => {
          let nvr = rows.find(i => i.cameraType === 0 || i.cameraType === 3)
          if (rows.length >= 1) {
            if (!nvr.roomName || !nvr.roomNum) {
              let t = rows.find(i => i.roomName && i.roomNum) || {}
              data.roomName = t.roomName || ''
              data.roomNum = t.roomNum || ''
              data.district = t.district || ''
              data.id = nvr.id
            }
            let succ = rows.filter(i => i.state === 5 && i.cameraType !== 3).length
            let cameraNum = succ === rows.length - 1 ? succ : succ + '/' + (rows.length - 1)
            if (!nvr.cameraNum || nvr.cameraNum !== cameraNum) {
              data.id = nvr.id
              data.cameraNum = cameraNum
            }
            if (Object.keys(data).length) {
              _a.$http.put('/kilo/camera', data)
            }
          }
        })
      )
      //)
    },
    // 修改深港科技厂商等 页面无法访问
    updateSgkj() {
      let arr = _k.selectedRows.length ? _k.selectedRows : _k.listData.filter(i => i.manufacturer === 'biandian')
      Promise.allSettled(
        arr.map(i =>
          _a.$http.put('/kilo/camera', {
            id: i.id,
            manufacturer: 'SG-ZNSPCL-SZ24',
            cameraType: 3,
            devVersion: '4.000.1FM8002.0.R 2025-03-17'
          })
        )
      )
    },
    updateNwkjSD() {
      let arr = _k.selectedRows.length ? _k.selectedRows : _k.listData
      Promise.allSettled(
        arr.map(i =>
          _a.$http.put('/kilo/camera', {
            id: i.id,
            manufacturer: 'NWKJ-GPG1163-IPC-SD',
            cameraType: 2,
            devVersion: 'V3.201.0000003.0'
          })
        )
      )
    },
    updateNwkjSC() {
      let arr = _k.selectedRows.length ? _k.selectedRows : _k.listData
      Promise.allSettled(
        arr.map(i =>
          _a.$http.put('/kilo/camera', {
            id: i.id,
            manufacturer: 'NWKJ-GPG1163-IPC-SC',
            cameraType: 1,
            devVersion: '3.146.1BTH000.0.R'
          })
        )
      )
    },
    // 修改厂商,版本等信息
    cannotAccess: [],
    batchModifyManufacturer() {
      let arr = _k.selectedRows.length ? _k.selectedRows : _k.listData.filter(i => !i.devVersion && i.cameraType !== 0)
      Promise.allSettled(
        arr.map(i => _a.$http.get('/kilo/camera/getIndex', { params: { id: i.id, cameraIp: i.cameraIp, cameraType: i.cameraType, state: i.state, gatewayDevIp: i.gatewayDevIp } }))
      ).then(r => {
        console.log(
          'res:',
          r.map(i => i.value.data)
        )
        _f.cannotAccess = _f.cannotAccess.concat(r.filter(i => i.value.data.other).map(i => i.value.data.ip))
      })
      // _f.batchModify({manufacturer:'General',devVersion: 'General-SD_V3.201.1BTH000.0: 2024-09-25'}, _k.listData.filter(i => temp2.includes(i.cameraIp)))
    },
    // 删除sdk接入上报数据
    deleteSdk() {
      let arr = _k.selectedRows.length ? _k.selectedRows : _k.listData
      let delArr = arr.filter(i => this.sdks.includes(i.gatewayDevIp) && i.cameraType !== 0 && i.cameraType !== 3 && i.state !== 5)

      let gate = [...new Set(delArr.map(i => i.gatewayDevIp))]
      console.log('删除gateIp:', gate)
      delArr.forEach(i => _a.$http.delete('/kilo/camera/' + i.id))
      // let deleteIp = arr.filter(i => sdkIp.includes(i.cameraIp) && !delArr.find(itm => itm.gatewayDevIp === i.gatewayDevIp))
      // console.log('从sdkIp删除gateIp:', [...new Set(deleteIp.map(i => i.gatewayDevIp))])
      // deleteIp.forEach(i => _a.$http.delete('/kilo/camera/' + i.id))
    },
    // 获取重复的摄像头ip
    getRepeatCameraIp() {
      _a.$http.post('/test/sql', { sql: 'select camera_ip as cameraIp, count(*) as count from kilo_camera group by camera_ip having count > 1' }).then(r =>
        console.log(
          'repeat:',
          r.data.map(i => i.cameraIp)
        )
      )
    },
    // 删除重复的摄像头ip,
    async deleteRepeatCameraIp(arr) {
      if (!arr) {
        arr = await _a.$http.post('/test/sql', { sql: 'select camera_ip as cameraIp, count(*) as count from kilo_camera group by camera_ip having count > 1' }).then(r => {
          let re = r.data.map(i => i.cameraIp).filter(i => i)
          console.log('repeat:', re)
          return re
        })
      }
      Promise.all(arr.map(i => _a.$http.get('/kilo/camera/list', { params: { cameraIp: i } }))).then(r => {
        r.forEach((itm, i) => {
          if (itm.rows[0].state === 0 || itm.rows[1].state === 5) {
            _a.$http.delete('/kilo/camera/' + itm.rows[0].id)
            if (itm.rows[0].state === 5) {
              _a.$http.put('/kilo/camera/system/config', [itm.rows[1]])
            }
          } else if (itm.rows[1].state === 0 || itm.rows[0].state === 5) {
            _a.$http.delete('/kilo/camera/' + itm.rows[1].id)
            if (itm.rows[1].state === 5) {
              _a.$http.put('/kilo/camera/system/config', [itm.rows[0]])
            }
          } else {
            _a.$http.delete('/kilo/camera/' + itm.rows[1].id)
          }
        })
      })
    },
    // 获取重复的摄像头国标
    getRepeatNvrGb() {
      _a.$http.post('/test/sql', { sql: 'select gb_code, count(*) as count from kilo_camera where gb_code like "4403010100118%" group by gb_code having count > 1' }).then(r =>
        console.log(
          'repeat:',
          r.data.map(i => i.gb_code.slice(-7))
        )
      )
    },
    // 获取重复的摄像头国标
    getRepeatGb() {
      _a.$http.post('/test/sql', { sql: 'select gb_code, count(*) as count from kilo_camera where gb_code like "4403010000132%" group by gb_code having count > 1' }).then(r =>
        console.log(
          'repeat:',
          r.data.map(i => i.gb_code.slice(-7))
        )
      )
    },
    // _a.$http.post('/test/sql', {sql:'select gb_code, count(*) as count from kilo_camera  where gb_code like "4403010000132%" group by gb_code having count > 1'})
    // 更新重复的国标
    async batchUpdateRepeatGb(arr) {
      if (!arr) {
        arr = await _a.$http
          .post('/test/sql', { sql: 'select gb_code, count(*) as count from kilo_camera where gb_code like "4403010000132%" group by gb_code having count > 1' })
          .then(r => r.data.map(i => i.gb_code.slice(-7)))
      }
      let gb = await _a.$http.post('/kilo/camera/queryGbCode', { gbCode: '44030100001321' }).then(r => +r.data.gbCode.slice(-6) + 1)
      arr.forEach(i => {
        _a.$http.get('/kilo/camera/list?gbCode=' + i).then(r => {
          // let aa = r.rows.find(i=>i.state<5) ? r.rows.filter(i=>i.state<5).slice(0,-1) : r.rows.slice(0,-1)
          let aa = r.rows.slice(0, -1)
          aa.forEach((itm, i) => {
            gb++
            itm.gbCode = '44030100001321' + gb.toString().padStart(6, '0')
            itm.toStationCode = '44030100001329' + gb.toString().padStart(6, '0')
          })
          // Promise.all(aa.map((itm, i)=>_a.$http.put('/kilo/camera', {
          aa.map((itm, i) =>
            _a.$http
              .put('/kilo/camera', {
                id: itm.id,
                gbCode: itm.gbCode,
                toStationCode: itm.toStationCode
              })
              .then(r => {
                console.log('aa:', itm.state)
                itm.state === 5 && _a.$http.put('/kilo/camera/system/config', [itm])
              })
          )
        })
      })
    },
    // 更新不一致ip,端口
    async updateStation(arr) {
      if (typeof arr === 'string') {
        arr = arr.split('\n').map(i => {
          let [ip, port] = i.split('\t')
          return { ip, port }
        })
      }
      let size = 30
      for (let i = 0; i < arr.length; i += size) {
        let batchData = arr.slice(i, i + size)
        await Promise.allSettled(
          batchData.map(itm =>
            _a.$http.get(`/kilo/camera/list?cameraIp=${itm.ip}&state=5`).then(async r => {
              if (r.rows.length === 1) {
                let { stationIp, id } = r.rows[0]
                let stationPort = +itm.port
                if (stationPort < 5080) {
                  stationIp = stationIp.includes(':') ? 'fc00:614:0:4500:0:1:1:93' : '172.1.1.93'
                } else {
                  stationIp = stationIp.includes(':') ? 'fc00:614:0:4500:0:1:1:182' : '172.1.1.182'
                }
                await _a.$http.put('/kilo/camera', { id, stationIp, stationPort }) //.then(r => )
                _a.$http.put('/kilo/camera/system/config', [{ ...r.rows[0], stationIp, stationPort }])
              }
            })
          )
        )
      }
    },
    // 更新国标配置
    async updateGb(gb) {
      let arr = (_k.selectedRows.length ? _k.selectedRows : _k.listData)[0]
      gb += ''
      let len = gb.length
      _a.$http.put('/kilo/camera', {
        id: arr.id,
        gbCode: arr.gbCode.slice(0, -len) + gb,
        toStationCode: arr.toStationCode.slice(0, -len) + gb
      })
    },
    // 更新国标并配置
    async batchModifyGb() {
      let arr = _k.selectedRows.length ? _k.selectedRows : _k.listData
      // let rr = await _a.$http.post('/test/sql', {sql:'select gb_code, count(*) as count from kilo_camera where gb_code like "4403010000132%" group by gb_code having count > 1'}).then(r=>r.data.map(i=>i.gb_code.slice(-7)))
      let gb = await _a.$http.post('/kilo/camera/queryGbCode', { gbCode: '44030100001321' }).then(r => +r.data.gbCode.slice(-6) + 1)
      arr.forEach((itm, i) => {
        itm.gbCode = '44030100001321' + (gb + i).toString().padStart(6, '0')
        itm.toStationCode = '44030100001329' + (gb + i).toString().padStart(6, '0')
      })
      Promise.all(
        arr.map((itm, i) =>
          _a.$http.put('/kilo/camera', {
            id: itm.id,
            gbCode: itm.gbCode,
            toStationCode: itm.toStationCode
          })
        )
      ).then(
        r => _a.$http.put('/kilo/camera/system/config', arr) // .then(res => _k.fetchList())_k.batchConfig() 离线或配置成功不会配置
      )
    },
    // 补充参数
    batchCommon() {
      let arr = _k.selectedRows.length ? _k.selectedRows : _k.listData
      arr
        .filter(i => !i.stationIp)
        .forEach(i =>
          _a.$http.put('/kilo/camera', {
            id: i.id,
            ...(i.cameraIp.includes(':') ? v6 : v4)
          })
        )
    },
    // 添加区域
    async batchModifyDistrict() {
      let arr = (_k.selectedRows.length ? _k.selectedRows : _k.listData).filter(i => !i.district && i.roomName)
      arr.forEach(i =>
        _a.$http.put('/kilo/camera', {
          id: i.id,
          district: _k.roomNames.find(itm => i.roomName.split('/')[0] === itm.label)?.district || ''
        })
      )
    },
    // 批量修改数据
    batchModify(obj, arr) {
      arr = arr || (_k.selectedRows.length ? _k.selectedRows : _k.listData)
      arr.forEach(i =>
        _a.$http.put('/kilo/camera', {
          id: i.id,
          ...obj
        })
      )
    },
    // 简化网关上报 例: '180.4.15.208 AH08527RAN00254 01:f8:ce:07:6a:9d:c4' | 'fc00:c314:10:1:3:1ac:363a:304 * 00:01:00:01:c7:a2:5c:44:00:21:db:15:0e:6c' ipv4自己传网关
    // 上报 postdata={"gatewayDevIp":"181.0.135.65", "cameraIp":"181.0.135.68", "cameraMac":"f8:ce:07:74:35:f5", "roomNum":"1030123260000000", "roomName":"F06神曲线/宁水花园公用开关房", "deviceName":"AH0736DPAN00078", "IPV6Address":"[]", "IPV4Address":"181.0.135.68", "MAC":"f8:ce:07:74:35:f5", "SN":"f8:ce:07:74:35:f5", "FirmwareVersion":"DianhongOS-1.0.0-NWKJ-SD_V3.201.130S002.0", "Manufacturer":"NWKJ-GPG1163-IPC-SD", "DeviceType":"2", "ChannelNum":"1", "HarmonyAuth":"DianhongOS-1.0.0-NWKJ-SD_V3.201.130S002.0", "Activated":"true"}
    gatewayPut(strs, gate) {
      let data = {},
        arr
      if (typeof strs === 'string') {
        arr = strs.split('\n')
      } else {
        return _a.$http.put('/kilo/camera', data).then(r => console.log(r.data))
      }
      for (let str of arr) {
        if (str.includes('fc00:c314')) {
          str = str.slice(str.indexOf('fc00:c314'))
        } else if (str.includes('180.')) {
          str = str.slice(str.indexOf('180.'))
        } else if (str.includes('181.')) {
          str = str.slice(str.indexOf('181.'))
        } else if (str.includes('182.')) {
          str = str.slice(str.indexOf('182.'))
        }
        let [cameraIp, ...tmp] = str.split(' ')
        // if (str.includes('*') && str.includes('fc00:')) {}
        // 从准入dhcp列表复制
        data.cameraIp = cameraIp
        let cameraMac = tmp.find(i => i.includes(':'))?.slice(-17) || ''
        cameraMac && (data.cameraMac = cameraMac)
        let gatewayDevIp = gate || cameraIp.slice(0, -2) + '01'
        if (!str.includes('fc00:c314') && !gate) {
          const gatewayEndings = [1, 17, 33, 49, 65, 81, 97, 113, 129, 145, 161, 177, 193, 209, 225, 241].reverse()
          let end = +cameraIp.split('.').at(-1)
          for (let e of gatewayEndings) {
            if (e < end) {
              end = e
              let t = cameraIp.split('.').slice(0, 3)
              t.push(e)
              gatewayDevIp = t.join('.')
              break
            }
          }
        }
        data.gatewayDevIp = gatewayDevIp
        _a.$http.put('/kilo/camera', data).then(r => console.log(r.data))
      }
    },
    // 根据网关上报扫描信息修改ip,mac,厂商,版本,类型,是否激活
    // 上报 postdata={"gatewayDevIp":"181.0.135.65", "cameraIp":"181.0.135.68", "cameraMac":"f8:ce:07:74:35:f5", "roomNum":"1030123260000000", "roomName":"F06神曲线/宁水花园公用开关房", "deviceName":"AH0736DPAN00078", "IPV6Address":"[]", "IPV4Address":"181.0.135.68", "MAC":"f8:ce:07:74:35:f5", "SN":"f8:ce:07:74:35:f5", "FirmwareVersion":"DianhongOS-1.0.0-NWKJ-SD_V3.201.130S002.0", "Manufacturer":"NWKJ-GPG1163-IPC-SD", "DeviceType":"2", "ChannelNum":"1", "HarmonyAuth":"DianhongOS-1.0.0-NWKJ-SD_V3.201.130S002.0", "Activated":"true"}
    // 扫描 {"IPV6Address":"[]", "IPV4Address":"181.0.86.19", "MAC":"5c:34:5b:b0:09:b2", "SN":"FM2995391", "FirmwareVersion":"V5.8.10", "Manufacturer":"senxu", "DeviceType":"2", "ChannelNum":"1", "HarmonyAuth":"DianhongOS 1.2.3", "Activated":"true"}
    gatewayPutObj(obj) {
      let arr = _k.selectedRows.length ? _k.selectedRows : _k.listData
      // 扫描数据
      if (!obj.gatewayDevIp || !obj.cameraIp) {
        obj.cameraMac = obj.MAC
        obj.cameraIp = obj.IPV6Address.includes('[fc00:') ? obj.IPV6Address.slice(1, -1) : obj.IPV4Address
        // ipv4的网关不确定,需要手动添加
        obj.gatewayDevIp = obj.gatewayDevIp || obj.cameraIp.slice(0, -2) + '01'
      }
      let t = arr.find(i => i.cameraMac === obj.cameraMac || i.cameraIp === obj.cameraIp)
      if (!t) {
        _a.$message.error('没有匹配的ip或mac, 已进行上报')
        obj.gatewayDevIp && this.gatewayPut(obj)
        return
      }
      _a.$http.put('/kilo/camera', {
        id: t.id,
        gatewayDevIp: t.gatewayDevIp,
        cameraIp: obj.cameraIp,
        cameraMac: obj.cameraMac,
        devVersion: obj.FirmwareVersion || '',
        cameraType: obj.DeviceType || 2,
        manufacturer: obj.Manufacturer,
        activatePwd: obj.Activated === 'true' || obj.Activated === true ? 'effw@1234' : ''
      })
    },
    // 传网关ip,修改nvrip,需勾选修改行
    modifyGatewayNvrip(gatewayDevIp) {
      let arr = (_k.selectedRows.length ? _k.selectedRows : _k.listData)[0]
      let tmp = gatewayDevIp.split(':')
      tmp[tmp.length - 1] = (parseInt(tmp.at(-1), 16) + 1).toString(16)
      let cameraIp = tmp.join(':')
      _a.$http.put('/kilo/camera', {
        id: arr.id,
        gatewayDevIp,
        cameraIp
      })
    },
    // 检查摄像头在线
    async checkCameraOnline(arr) {
      if (!arr) {
        arr = (_k.selectedRows.length ? _k.selectedRows : _k.listData).map(i => ({ cameraIp: i.cameraIp, cameraType: i.cameraType, id: i.id }))
      } else if (typeof arr === 'string') {
        arr = arr.split('\n')
        arr = arr.map(i => {
          let [cameraIp, id] = i.split(/\s?\t/)
          return { id, cameraIp }
        })
      }
      let size = 50
      let ips = arr.map(i => i.cameraIp),
        res = { succ: [], fail: [] }
      for (let i = 0; i < arr.length; i += size) {
        let batchData = arr.slice(i, i + size)
        // await Promise.allSettled(batchData.map(i => _a.$http.get(`/kilo/camera/online?id=${i.id}&cameraIp=${i.camera_ip}`)))
        await Promise.allSettled(batchData.map(i => _a.$http.get(`/kilo/camera/online?id=${i.id}&cameraIp=${i.cameraIp}`))).then(r => {
          r.forEach((itm, i) => {
            if (itm.status === 'fulfilled' && itm?.value?.code === 200) {
              res.succ.push(ips[i])
            } else {
              res.fail.push(ips[i])
            }
          })
        })
      }
      console.log('摄像头在线:', res.succ)
      console.log('摄像头离线:', res.fail)
    },
    // 检查网关在线并删除网关不通的摄像头,允许传网关数组
    gatewayDeleteOffline(del, flag) {
      let arr = _k.selectedRows.length ? _k.selectedRows : _k.listData
      let gateways = [...new Set(arr.map(i => i.gatewayDevIp))]
      if (Array.isArray(del)) {
        gateways = del
        del = flag
      }
      // let gateways = arr.map(i => ({gatewayDevIp:i.gatewayDevIp,id:i.id}))
      console.log('所有gateway:', gateways)
      Promise.all(gateways.map(i => _a.$http.get('/kilo/camera/online?gatewayDevIp=' + i))).then(r => {
        let offline = r.filter(i => i.code !== 200).map(i => i.ip)
        console.log(
          '网关在线:',
          gateways.filter(i => !offline.includes(i))
        )
        console.log('网关离线:', offline)
        del && arr.filter(i => offline.includes(i.gatewayDevIp)).forEach(i => _a.$http.delete('/kilo/camera/' + i.id))
      })
    },
    // 网关已上报过,删除空数据,先过滤摄像头Ip为null
    gatewayDeleteEmpty() {
      let arr = _k.selectedRows.length ? _k.selectedRows : _k.listData
      // let gateways = [... new Set(arr.map(i => i.gatewayDevIp))]
      let gateways = arr.map(i => ({ gatewayDevIp: i.gatewayDevIp, id: i.id }))
      console.log('gateways:', gateways)
      Promise.all(gateways.map(i => _a.$http.get('/kilo/camera/list', { params: { gatewayDevIp: i.gatewayDevIp } }))).then(r => {
        r.forEach((itm, i) => {
          itm.rows.length > 1 && _a.$http.delete('/kilo/camera/' + gateways[i].id)
        })
      })
    },
    // 检查网关是否sdk接入
    gatewayCheckSdk() {
      let arr = (_k.selectedRows.length ? _k.selectedRows : _k.listData).map(i => i.gatewayDevIp)
      arr = [...new Set(arr)]
      let gateway = arr.reduce(
        (acc, item) => {
          if (this.sdks.includes(item)) {
            acc.sdk.push(item)
          } else {
            acc.nosdk.push(item)
          }
          return acc
        },
        { sdk: [], nosdk: [] }
      )
      console.log('gateway:', gateway)
      // delArr.forEach(i => _a.$http.delete('/kilo/camera/'+i.id))
    },
    // 文件下载
    saveFile(data, name = 'file.txt') {
      const link = document.createElement('a')
      Array.isArray(data) && (data = data.join('\n'))
      var blob = new Blob([data], { type: 'text/plain;charset=utf-8' })
      link.href = URL.createObjectURL(blob)
      // 对下载的文件命名
      link.download = name
      // link.download = 'data.doc';
      link.click()
    }
  }
  window._axios = new HttpClient()
  // 封装fetch使用超时
  function fetchTimeout(url, options, timeout = 5000) {
    // 默认选项
    const defaults = {
      type: 'GET'
      // dataType: 'json'
    }
    const controller = new AbortController()
    const { signal } = controller
    const timeoutId = setTimeout(() => {
      controller.abort('超时')
    }, timeout)
    // 合并用户选项和默认选项
    const settings = { ...defaults, ...options }
    // 处理数据类型
    let fetchOptions = {
      method: settings.type.toUpperCase(),
      signal
    }

    // 处理数据
    let data = settings.data
    if (data && settings.type.toUpperCase() === 'GET') {
      // 追加到 URL 中
      const queryString = new URLSearchParams(data).toString()
      url += '?' + queryString
    } else if (data && settings.type.toUpperCase() in ['POST', 'PUT']) {
      // 转换为 JSON 格式
      fetchOptions.body = JSON.stringify(data)
      fetchOptions.headers = {
        'Content-Type': 'application/json'
      }
    }
    // 发起 fetch 请求
    return fetch(url, fetchOptions)
      .then(response => {
        clearTimeout(timeoutId)
        if (!response.ok) {
          throw new Error('Network response was not ok')
        }
        return response
      })
      .catch(error => {
        clearTimeout(timeoutId)
        throw error
      })
  }
})()
