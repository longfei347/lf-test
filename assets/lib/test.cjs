const fs = require('fs')
const path = require('path')

// 指定要遍历的目录
const directoryPath = path.join(__dirname, 'pages')
// 指定要导出文件路径的文件
const outputFilePath = path.join(__dirname, 'fileList.js')

// 用于存储所有文件路径的数组
const fileList = []

// 遍历目录的函数
function traverseDirectory(currentPath) {
  // 读取目录下的所有内容
  fs.readdirSync(currentPath).forEach(file => {
    const fullPath = path.join(currentPath, file)
    // 检查这个路径是文件还是目录
    if (fs.statSync(fullPath).isDirectory()) {
      // 如果是目录，递归调用遍历函数
      traverseDirectory(fullPath)
    } else {
      // 如果是文件，添加到 fileList 数组中
      fileList.push(fullPath)
    }
  })
}

// 将文件路径数组转换为 JavaScript 模块格式的字符串
function generateFileListModule(fileList) {
  return `module.exports = ${JSON.stringify(fileList, null, 2)};\n`
}

// 开始遍历目录
traverseDirectory(directoryPath)

// 生成文件内容并写入到指定的 JavaScript 文件
const fileContent = generateFileListModule(fileList)
fs.writeFileSync(outputFilePath, fileContent)

console.log(`文件路径已导出到 ${outputFilePath}`)
