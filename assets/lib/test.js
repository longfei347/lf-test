// 2024-06-21
// 2024-06-24
// 2024-06-25
// 2024-06-26
// 2024-06-27
// 2024-06-28
function generatePassword() {
  const length = Math.floor(Math.random() * 9) + 8 // 随机长度8-16
  const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*?~^'

  let password = ''
  for (let i = 0; i < length; i++) {
    password += charset.charAt(Math.floor(Math.random() * charset.length))
  }

  return password
}

function validatePassword(password) {
  // 校验密码长度
  if (password.length < 8 || password.length > 16) {
    return false
  }

  // 校验密码包含大写字母、小写字母、数字和特殊符号
  const hasUpperCase = /[A-Z]/.test(password)
  const hasLowerCase = /[a-z]/.test(password)
  const hasNumbers = /\d/.test(password)
  const hasSpecialChars = /[!@#$%&*?~^]/.test(password)

  return hasUpperCase && hasLowerCase && hasNumbers && hasSpecialChars
}

// 使用示例
const password = generatePassword()
console.log(`Generated Password: ${password}`)

// 校验密码
if (validatePassword(password)) {
  console.log('Password is valid.')
} else {
  console.log('Password is invalid.')
}

// 随机生成的 6 位数字密码
function generateRandomPassword() {
  const min = 100000
  const max = 999999
  return Math.floor(Math.random() * (max - min + 1)) + min
}

const randomPassword = generateRandomPassword()
console.log('随机生成的 6 位数字密码:', randomPassword)

// 随机生成8位字母和数字的密码
function generateRandomPassword() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let password = ''
  for (let i = 0; i < 8; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return password
}
fastify.post('/kilo/camera', async function (request, reply) {
  let data = request.body

  const sql = `INSERT INTO kilo_camera (user,pass) VALUES (${data.values.map(() => '?').join(', ')})`
  const [result] = await connection.query(sql, values)
  if (result.affectedRows === 1) {
    console.log('添加成功')
    process.env.NODE_ENV === 'production' && (data = await syncCamera(data))
    sendCamera(data, headers)
  }
})

// const [res] = await connection.query(`select count(0) as total from kilo_camera where camera_ip = ? and camera_mac = ?`, [data.cameraIp, data.cameraMac])
// if (res[0].total > 0) {
//   console.log('🚀 ~ 该摄像头已存在')
//   // return { msg: '该摄像头已存在', code: 200, data }
// }

// let rooms = []
// import('../../assets/roomName.json').then(r => {
//   console.log("🚀 ~ import ~ r:", r)

//   rooms = r.default
// })
let roomNum = ref('')
watch(roomNum, newValue => {
  const selectedOption = rooms.find(option => option.code === newValue)
  if (selectedOption) {
    roomName.value = selectedOption.name
  }
})
fastify.log.stream = pino.multistream([
  // pino.pretty(),
  pino.destination({
    dest: './logs/app.log',
    level: 'info',
    sync: false
  }),
  pino.destination({
    dest: './logs/error.log',
    level: 'error',
    sync: false
  }),
  pino.destination({
    dest: './logs/warn.log',
    level: 'warn',
    sync: false
  })
])

let diff = Object.keys(data).some(itm => {
  if (data[itm] && camelData[itm] !== data[itm]) {
    return true
  }
})
if (diff) {
  await updateCamera(Object.assign(camelData, data))
}
sendNvr(camelData, headers)

// 定时任务每天
// const mysql = require('mysql2/promise')
// const cron = require('node-cron')

// 创建数据库连接
async function createConnection() {
  return await mysql.createConnection({
    host: 'localhost',
    user: 'your_username',
    password: 'your_password',
    database: 'your_database'
  })
}

// 查询并删除 state:6 的离线设备
async function deleteOfflineDevices() {
  const connection = await createConnection()

  try {
    const [rows] = await connection.execute('DELETE FROM kilo_camera WHERE state = 6 AND update_time < NOW() - INTERVAL 1 DAY')

    console.log(`Deleted ${rows.affectedRows} rows`)
  } catch (error) {
    console.error('Error deleting offline devices:', error)
  } finally {
    connection.end()
  }
}

// 设置定时任务，每天执行一次
cron.schedule('0 0 * * *', async () => {
  console.log('Running deleteOfflineDevices task...')
  await deleteOfflineDevices()
})

console.log('Cron job started')
// ////
let aa = {
  roomNum: 'SZCP010121',
  roomName: '电房001/防区001',
  nvrIp: '192.168.10.1',
  gatewayDevIp: '192.168.10.12',
  gatewayDevPort: 5060,
  url: 'https://nvrIP:nvr端口/nvr/camera',
  cameraIp: '192.168.10.12',
  cameraMac: '00:00:00:36',
  snNum: '10909223',
  manufacturer: 'HK',
  cameraType: 1,
  devVersion: '1.0.1',
  channelNum: 1,
  harmonyAuth: 'iwwwwwwwwweew21212='
}
console.log('🚀 ~ request:', Object.keys(request), request.headers.origin)


fastify.setErrorHandler((error, request, reply) => {
  // Log the stack trace
  console.error(error.stack)
  // Send a generic error response to the client
  reply.status(500).send({ error: 'Internal Server Error' })
})

_a.$http
  .post('https://180.101.38.61:8443/index/Login/LoginForm', 'id=568870842324754&cameraIp=127.0.0.1', {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
  })
  .then(res => {
    console.log(res)
  })

// const os = require('os')
// const arpCache = require('node-arp-cache')
// 获取本机IP地址
function getLocalIP() {
  const interfaces = os.networkInterfaces()
  for (const key in interfaces) {
    const addresses = interfaces[key]
    for (const address of addresses) {
      if (address.family === 'IPv4' && !address.internal) {
        return address.address
      }
    }
  }
  return null
}
// const IpsAndMacs = await arpCache.getIpsAndMacsInSubnet(startIP, endIP, subnetMask)
arp.getMAC(ip, function (err, macAddress) {
  if (!err) {
    // console.log(`IP 地址 ${ipAddress} 对应的 MAC 地址是：${macAddress}`)
    IpsAndMacs.push({ ip, mac: macAddress })
  } else {
    console.error('该IP不通：', ip)
  }
})

/* for (let i = start; i <= end; i++) {
  let ipAddress = localIPParts.slice(0, 3).join('.') + '.' + i
  // 将异步结果返回到IpsAndMacs数组中 封装promise
  let ips = await getMACWithPromise(ipAddress)
  console.log('🚀 ~ ips:', ips)
  if (ips.mac) {
    IpsAndMacs.push(ips)
  }
} */

/* let source = new EventSource('http://127.0.0.1:10000/api/kilo/camera/getSse')
source.onmessage = (event) => {
  console.log("🚀 ~ mounted ~ event:", event)
  // var data = JSON.parse(event.data)
  // console.log("🚀 ~ mounted ~ data:", data)
  // document.getElementById('data').innerHTML += '<p>' + data.time + ': ' + data.message + '</p>';
  // ElMessage.success(data)
}
source.onerror = (error) => {
  console.error('source failed:', error);
  console.log("🚀 ~ mounted ~ this.eventSource.readyState:", source.readyState, EventSource.CLOSED)
  if (source.readyState === EventSource.CLOSED) {
    // this.disconnectFromSSE();
    // source.close();
  }
}
this.source = source */

$(document).ready(function () {
  // 创建 MutationObserver 实例
  const observer = new MutationObserver(mutations => {
    mutations.forEach(mutation => {
      if (mutation.addedNodes.length > 0) {
        mutation.addedNodes.forEach(node => {
          if (node.tagName === 'IFRAME') {
            handleIframeLoad(node)
          }
        })
      }
    })
  })
  // 配置观察选项
  const config = { childList: true, subtree: true }
  // 开始观察 .layui-body 下的变化
  const targetNode = document.querySelector('.layui-body')
  observer.observe(targetNode, config)
  // 处理新添加的 iframe 加载完成后的逻辑
  function handleIframeLoad(iframe) {
    $(iframe).one('load', function () {
      const iframeSrc = iframe.src
      // 检查 iframe 的 src 是否为指定路径
      if (iframeSrc.includes('/index/SystemManage/ExternalDomain')) {
        // 获取 iframe 的文档对象
        const iframeDocument = iframe.contentDocument || iframe.contentWindow.document
        $(iframeDocument).find('#LocalDomaincode').prop('readonly', false)
        $(iframeDocument).find('#interconnectDomaincode').prop('readonly', false)
        // 修改 iframe 内部的 #LocalDomaincode 元素属性
        // const localDomainCode = $(iframeDocument).find('#LocalDomaincode');
        // if (localDomainCode.length) {
        //     localDomainCode.prop('readonly', false);
        //     console.log('Modified #LocalDomaincode to be non-readonly');
        // } else {
        //     console.log('#LocalDomaincode not found in the iframe');
        // }
      }
    })
  }
})

const user = {
  sysUserAccount: 'longfei',
  systemNo: 'CSSPCLIENT',
  showWindow: true
}
fetch('http://127.0.0.1:30001/face_verify', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  },
  body: JSON.stringify(user)
})
  .then(response => {
    if (!response.ok) {
      throw new Error('Network response was not ok ' + response.statusText)
    }
    return response.json() // 解析JSON响应
  })
  .then(data => {
    console.log('Success:', data)
  })
  .catch(error => {
    console.error('Error:', error)
  })

const headerStyle = {
  font: { bold: true, color: '#007bff' },
  alignment: { horizontal: 'center' },
  border: { top: { style: 'thin' }, bottom: { style: 'thin' } }
}
// XLSX.utils.sheet_set_range_style(worksheet, 'A1:J1', headerStyle);
// XLSX.utils.sheet_set_row_style(worksheet, 0, headerStyle);
const range = XLSX.utils.decode_range(worksheet['!ref'])
for (let col = range.s.c; col <= range.e.c; col++) {
  const cellAddress = XLSX.utils.encode_cell({ r: 0, c: col })
  if (!worksheet[cellAddress]) continue // 如果单元格不存在，则跳过
  worksheet[cellAddress].s = headerStyle // 应用样式
}

function fetchWithTimeout(url, options = {}, timeout = 3000) {
  const controller = new AbortController()
  const signal = controller.signal

  // 设置超时定时器
  const timeoutId = setTimeout(() => {
    controller.abort() // 中止请求
  }, timeout)

  return fetch(url, { ...options, signal }) // 发起 fetch 请求
    .then(response => {
      clearTimeout(timeoutId) // 清除定时器
      return response
    })
    .catch(error => {
      clearTimeout(timeoutId) // 清除定时器
      if (error.name === 'AbortError') {
        throw new Error('请求超时') // 抛出自定义超时错误
      }
      throw error // 抛出其他错误
    })
}
const batchSize = 100 // 每次提交100个
arr = temp1.data
for (let i = 0; i < arr.length; i += 100) {
  const batchData = arr.slice(i, i + batchSize)
  // temp1.map(i=>_a.$http.put('/ipMacManage', { id:i.id, substation:aa.find(i=>i.line==i.line)?.substation || ''}))
  await Promise.allSettled(batchData.map(i => _a.$http.put('/ipMacManage', { id: i.id, substation: aa.find(i => i.line == i.line)?.substation || '' })))
}

const handleImport = evt => {
  const file = evt.target.files[0]

  const reader = new FileReader()
  reader.readAsArrayBuffer(file)
  // reader.readAsText(file, 'gb2312')
  reader.onload = e => {
    const data = new Uint8Array(e.target.result)
    const workbook = XLSX.read(data, { type: 'array' })
    let jsonData = []
    // 去掉最后的空白表
    for (let i = 0; i < workbook.SheetNames.length; i++) {
      const firstSheetName = workbook.SheetNames[i]
      let worksheet = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheetName])
      jsonData = jsonData.concat(worksheet)
    }
    console.log('🚀 ~ handleImport ~ jsonData:', jsonData)
    return
  }
}
