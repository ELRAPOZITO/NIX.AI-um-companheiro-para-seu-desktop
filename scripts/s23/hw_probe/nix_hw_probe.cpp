// NIX.AI Hardware Probe for Samsung Galaxy S23 Ultra (SM-S918B / Snapdragon 8 Gen 2)
// Lightweight, read-only / 1ms compute verification for CPU ISA, Vulkan, OpenCL, and Hexagon NPU.
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <sys/auxv.h>
#include <unistd.h>
#include <vector>

#ifndef HWCAP_ASIMDHP
#define HWCAP_ASIMDHP (1 << 10)
#endif
#ifndef HWCAP_ASIMDDP
#define HWCAP_ASIMDDP (1 << 20)
#endif
#ifndef HWCAP_FPHP
#define HWCAP_FPHP (1 << 9)
#endif
#ifndef HWCAP2_I8MM
#define HWCAP2_I8MM (1 << 13)
#endif
#ifndef HWCAP2_BF16
#define HWCAP2_BF16 (1 << 14)
#endif
#ifndef HWCAP_SVE
#define HWCAP_SVE (1 << 22)
#endif

static void probe_cpu() {
    printf("=== [1] CPU ARM64 ISA ===\n");
    unsigned long h1 = getauxval(AT_HWCAP);
    unsigned long h2 = getauxval(AT_HWCAP2);
    printf("AT_HWCAP=0x%lx AT_HWCAP2=0x%lx\n", h1, h2);
    printf("FP16=%d ASIMDHP=%d DOTPROD=%d I8MM=%d BF16=%d SVE=%d\n",
           !!(h1 & HWCAP_FPHP), !!(h1 & HWCAP_ASIMDHP), !!(h1 & HWCAP_ASIMDDP),
           !!(h2 & HWCAP2_I8MM), !!(h2 & HWCAP2_BF16), !!(h1 & HWCAP_SVE));
    printf("sysconf(_SC_NPROCESSORS_ONLN)=%ld\n", sysconf(_SC_NPROCESSORS_ONLN));
}

// Minimal OpenCL ABI types & constants (no external header needed)
typedef int32_t cl_int;
typedef uint32_t cl_uint;
typedef uint64_t cl_ulong;
typedef uint64_t cl_bitfield;
typedef void* cl_platform_id;
typedef void* cl_device_id;
typedef void* cl_context;
typedef void* cl_command_queue;
typedef void* cl_mem;
typedef void* cl_program;
typedef void* cl_kernel;

#define CL_DEVICE_TYPE_GPU (1 << 2)
#define CL_DEVICE_NAME 0x102B
#define CL_DEVICE_VENDOR 0x102C
#define CL_DEVICE_VERSION 0x102F
#define CL_DEVICE_MAX_COMPUTE_UNITS 0x1002
#define CL_DEVICE_MAX_CLOCK_FREQUENCY 0x100C
#define CL_DEVICE_GLOBAL_MEM_SIZE 0x101F
#define CL_DEVICE_LOCAL_MEM_SIZE 0x1023
#define CL_DEVICE_EXTENSIONS 0x1030
#define CL_MEM_READ_ONLY (1 << 2)
#define CL_MEM_WRITE_ONLY (1 << 1)
#define CL_MEM_COPY_HOST_PTR (1 << 5)

static void probe_opencl() {
    printf("\n=== [2] GPU ADRENO 740 OPENCL ===\n");
    const char* paths[] = {"/vendor/lib64/libOpenCL.so", "libOpenCL.so", "/system/vendor/lib64/libOpenCL.so"};
    void* lib = nullptr;
    const char* loaded_path = nullptr;
    for (const char* p : paths) {
        lib = dlopen(p, RTLD_NOW | RTLD_LOCAL);
        if (lib) { loaded_path = p; break; }
    }
    if (!lib) {
        printf("OPENCL_DLOPEN_FAIL: %s\n", dlerror());
        return;
    }
    printf("Loaded: %s\n", loaded_path);

    auto p_clGetPlatformIDs = (cl_int(*)(cl_uint, cl_platform_id*, cl_uint*))dlsym(lib, "clGetPlatformIDs");
    auto p_clGetDeviceIDs = (cl_int(*)(cl_platform_id, cl_bitfield, cl_uint, cl_device_id*, cl_uint*))dlsym(lib, "clGetDeviceIDs");
    auto p_clGetDeviceInfo = (cl_int(*)(cl_device_id, cl_uint, size_t, void*, size_t*))dlsym(lib, "clGetDeviceInfo");
    auto p_clCreateContext = (cl_context(*)(const intptr_t*, cl_uint, const cl_device_id*, void*, void*, cl_int*))dlsym(lib, "clCreateContext");
    auto p_clCreateCommandQueue = (cl_command_queue(*)(cl_context, cl_device_id, cl_bitfield, cl_int*))dlsym(lib, "clCreateCommandQueue");
    auto p_clCreateBuffer = (cl_mem(*)(cl_context, cl_bitfield, size_t, void*, cl_int*))dlsym(lib, "clCreateBuffer");
    auto p_clCreateProgramWithSource = (cl_program(*)(cl_context, cl_uint, const char**, const size_t*, cl_int*))dlsym(lib, "clCreateProgramWithSource");
    auto p_clBuildProgram = (cl_int(*)(cl_program, cl_uint, const cl_device_id*, const char*, void*, void*))dlsym(lib, "clBuildProgram");
    auto p_clCreateKernel = (cl_kernel(*)(cl_program, const char*, cl_int*))dlsym(lib, "clCreateKernel");
    auto p_clSetKernelArg = (cl_int(*)(cl_kernel, cl_uint, size_t, const void*))dlsym(lib, "clSetKernelArg");
    auto p_clEnqueueNDRangeKernel = (cl_int(*)(cl_command_queue, cl_kernel, cl_uint, const size_t*, const size_t*, const size_t*, cl_uint, const void*, void*))dlsym(lib, "clEnqueueNDRangeKernel");
    auto p_clEnqueueReadBuffer = (cl_int(*)(cl_command_queue, cl_mem, cl_uint, size_t, size_t, void*, cl_uint, const void*, void*))dlsym(lib, "clEnqueueReadBuffer");
    auto p_clFinish = (cl_int(*)(cl_command_queue))dlsym(lib, "clFinish");

    cl_platform_id plat = nullptr;
    cl_uint nplat = 0;
    cl_int err = p_clGetPlatformIDs(1, &plat, &nplat);
    printf("clGetPlatformIDs: err=%d count=%u\n", err, nplat);
    if (err != 0 || nplat == 0) { dlclose(lib); return; }

    cl_device_id dev = nullptr;
    cl_uint ndev = 0;
    err = p_clGetDeviceIDs(plat, CL_DEVICE_TYPE_GPU, 1, &dev, &ndev);
    printf("clGetDeviceIDs(GPU): err=%d count=%u\n", err, ndev);
    if (err != 0 || ndev == 0) { dlclose(lib); return; }

    char name[256] = {}, ver[256] = {}, exts[4096] = {};
    cl_uint cu = 0, clk = 0;
    cl_ulong gmem = 0, lmem = 0;
    p_clGetDeviceInfo(dev, CL_DEVICE_NAME, sizeof(name), name, nullptr);
    p_clGetDeviceInfo(dev, CL_DEVICE_VERSION, sizeof(ver), ver, nullptr);
    p_clGetDeviceInfo(dev, CL_DEVICE_MAX_COMPUTE_UNITS, sizeof(cu), &cu, nullptr);
    p_clGetDeviceInfo(dev, CL_DEVICE_MAX_CLOCK_FREQUENCY, sizeof(clk), &clk, nullptr);
    p_clGetDeviceInfo(dev, CL_DEVICE_GLOBAL_MEM_SIZE, sizeof(gmem), &gmem, nullptr);
    p_clGetDeviceInfo(dev, CL_DEVICE_LOCAL_MEM_SIZE, sizeof(lmem), &lmem, nullptr);
    p_clGetDeviceInfo(dev, CL_DEVICE_EXTENSIONS, sizeof(exts), exts, nullptr);

    printf("Device: %s | Version: %s\n", name, ver);
    printf("ComputeUnits=%u MaxClock=%uMHz GlobalMem=%lluMB LocalMem=%lluKB\n",
           cu, clk, (unsigned long long)(gmem / (1024ULL * 1024ULL)),
           (unsigned long long)(lmem / 1024ULL));
    printf("Has cl_khr_fp16=%d cl_khr_subgroups=%d cl_qcom_dot_product8=%d cl_arm_integer_dot_product=%d\n",
           strstr(exts, "cl_khr_fp16") != nullptr,
           strstr(exts, "cl_khr_subgroups") != nullptr,
           strstr(exts, "cl_qcom_dot_product8") != nullptr,
           strstr(exts, "dot_product") != nullptr);

    // Execute tiny 1024-element vector-add compute kernel to prove real GPU execution
    cl_context ctx = p_clCreateContext(nullptr, 1, &dev, nullptr, nullptr, &err);
    cl_command_queue q = p_clCreateCommandQueue(ctx, dev, 0, &err);
    const size_t N = 1024;
    std::vector<float> a(N, 1.5f), b(N, 2.25f), c(N, 0.0f);
    cl_mem ma = p_clCreateBuffer(ctx, CL_MEM_READ_ONLY | CL_MEM_COPY_HOST_PTR, N * sizeof(float), a.data(), &err);
    cl_mem mb = p_clCreateBuffer(ctx, CL_MEM_READ_ONLY | CL_MEM_COPY_HOST_PTR, N * sizeof(float), b.data(), &err);
    cl_mem mc = p_clCreateBuffer(ctx, CL_MEM_WRITE_ONLY, N * sizeof(float), nullptr, &err);
    const char* src = "__kernel void vadd(__global const float* a, __global const float* b, __global float* c){ int i=get_global_id(0); c[i]=a[i]+b[i]; }";
    cl_program prog = p_clCreateProgramWithSource(ctx, 1, &src, nullptr, &err);
    err = p_clBuildProgram(prog, 1, &dev, nullptr, nullptr, nullptr);
    cl_kernel k = p_clCreateKernel(prog, "vadd", &err);
    p_clSetKernelArg(k, 0, sizeof(cl_mem), &ma);
    p_clSetKernelArg(k, 1, sizeof(cl_mem), &mb);
    p_clSetKernelArg(k, 2, sizeof(cl_mem), &mc);
    err = p_clEnqueueNDRangeKernel(q, k, 1, nullptr, &N, nullptr, 0, nullptr, nullptr);
    p_clFinish(q);
    p_clEnqueueReadBuffer(q, mc, 1, 0, N * sizeof(float), c.data(), 0, nullptr, nullptr);
    bool ok = (err == 0 && c[0] == 3.75f && c[N - 1] == 3.75f);
    printf("OPENCL_KERNEL_EXEC: %s (err=%d c[0]=%.2f c[1023]=%.2f)\n", ok ? "PASS" : "FAIL", err, c[0], c[N - 1]);
    dlclose(lib);
}

// Minimal Vulkan ABI check
#include <vulkan/vulkan.h>
static void probe_vulkan() {
    printf("\n=== [3] GPU ADRENO 740 VULKAN ===\n");
    void* lib = dlopen("libvulkan.so", RTLD_NOW | RTLD_LOCAL);
    if (!lib) { printf("VULKAN_DLOPEN_FAIL: %s\n", dlerror()); return; }
    auto p_vkCreateInstance = (PFN_vkCreateInstance)dlsym(lib, "vkCreateInstance");
    auto p_vkEnumeratePhysicalDevices = (PFN_vkEnumeratePhysicalDevices)dlsym(lib, "vkEnumeratePhysicalDevices");
    auto p_vkGetPhysicalDeviceProperties = (PFN_vkGetPhysicalDeviceProperties)dlsym(lib, "vkGetPhysicalDeviceProperties");
    auto p_vkGetPhysicalDeviceMemoryProperties = (PFN_vkGetPhysicalDeviceMemoryProperties)dlsym(lib, "vkGetPhysicalDeviceMemoryProperties");
    auto p_vkGetPhysicalDeviceQueueFamilyProperties = (PFN_vkGetPhysicalDeviceQueueFamilyProperties)dlsym(lib, "vkGetPhysicalDeviceQueueFamilyProperties");
    auto p_vkDestroyInstance = (PFN_vkDestroyInstance)dlsym(lib, "vkDestroyInstance");

    VkApplicationInfo app{};
    app.sType = VK_STRUCTURE_TYPE_APPLICATION_INFO;
    app.pApplicationName = "nix_hw_probe";
    app.apiVersion = VK_API_VERSION_1_3;
    VkInstanceCreateInfo ici{};
    ici.sType = VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO;
    ici.pApplicationInfo = &app;
    VkInstance inst = VK_NULL_HANDLE;
    VkResult res = p_vkCreateInstance(&ici, nullptr, &inst);
    printf("vkCreateInstance: res=%d\n", (int)res);
    if (res != VK_SUCCESS) { dlclose(lib); return; }

    uint32_t count = 0;
    p_vkEnumeratePhysicalDevices(inst, &count, nullptr);
    std::vector<VkPhysicalDevice> devs(count);
    p_vkEnumeratePhysicalDevices(inst, &count, devs.data());
    printf("PhysicalDevices=%u\n", count);
    for (uint32_t i = 0; i < count; ++i) {
        VkPhysicalDeviceProperties props{};
        p_vkGetPhysicalDeviceProperties(devs[i], &props);
        printf("Dev[%u]: %s | API=%u.%u.%u | Driver=0x%x\n", i, props.deviceName,
               VK_VERSION_MAJOR(props.apiVersion), VK_VERSION_MINOR(props.apiVersion),
               VK_VERSION_PATCH(props.apiVersion), props.driverVersion);
        VkPhysicalDeviceMemoryProperties mem{};
        p_vkGetPhysicalDeviceMemoryProperties(devs[i], &mem);
        for (uint32_t h = 0; h < mem.memoryHeapCount; ++h) {
            printf("  Heap[%u]: %llu MB flags=0x%x\n", h,
                   (unsigned long long)(mem.memoryHeaps[h].size / (1024ULL * 1024ULL)),
                   mem.memoryHeaps[h].flags);
        }
        uint32_t qf = 0;
        p_vkGetPhysicalDeviceQueueFamilyProperties(devs[i], &qf, nullptr);
        std::vector<VkQueueFamilyProperties> qprops(qf);
        p_vkGetPhysicalDeviceQueueFamilyProperties(devs[i], &qf, qprops.data());
        for (uint32_t q = 0; q < qf; ++q) {
            printf("  QueueFamily[%u]: count=%u flags=0x%x (compute=%d)\n", q,
                   qprops[q].queueCount, qprops[q].queueFlags, !!(qprops[q].queueFlags & VK_QUEUE_COMPUTE_BIT));
        }
    }
    p_vkDestroyInstance(inst, nullptr);
    dlclose(lib);
}

static void probe_hexagon_npu() {
    printf("\n=== [4] NPU QUALCOMM HEXAGON (HTP v73 / CDSP / QNN) ===\n");
    const char* devs[] = {"/dev/adsprpc-smd", "/dev/adsprpc-smd-secure"};
    for (const char* d : devs) {
        int fd_ro = open(d, O_RDONLY);
        int e_ro = errno;
        if (fd_ro >= 0) close(fd_ro);
        int fd_rw = open(d, O_RDWR);
        int e_rw = errno;
        if (fd_rw >= 0) close(fd_rw);
        printf("open(%s): O_RDONLY=%s(%d) O_RDWR=%s(%d)\n", d,
               fd_ro >= 0 ? "OK" : strerror(e_ro), fd_ro >= 0 ? 0 : e_ro,
               fd_rw >= 0 ? "OK" : strerror(e_rw), fd_rw >= 0 ? 0 : e_rw);
    }

    void* cdsp = dlopen("/vendor/lib64/libcdsprpc.so", RTLD_NOW | RTLD_LOCAL);
    if (!cdsp) cdsp = dlopen("libcdsprpc.so", RTLD_NOW | RTLD_LOCAL);
    if (!cdsp) {
        printf("libcdsprpc.so dlopen FAIL: %s\n", dlerror());
    } else {
        printf("libcdsprpc.so dlopen: OK\n");
        auto p_rpcmem_init = (void(*)())dlsym(cdsp, "rpcmem_init");
        auto p_rpcmem_alloc = (void*(*)(int, uint32_t, int))dlsym(cdsp, "rpcmem_alloc");
        auto p_rpcmem_free = (void(*)(void*))dlsym(cdsp, "rpcmem_free");
        auto p_remote_handle64_open = (int(*)(const char*, uint64_t*))dlsym(cdsp, "remote_handle64_open");
        auto p_remote_handle64_close = (int(*)(uint64_t))dlsym(cdsp, "remote_handle64_close");
        printf("  syms: rpcmem_init=%d rpcmem_alloc=%d remote_handle64_open=%d\n",
               !!p_rpcmem_init, !!p_rpcmem_alloc, !!p_remote_handle64_open);
        if (p_rpcmem_init && p_rpcmem_alloc && p_rpcmem_free) {
            p_rpcmem_init();
            void* buf = p_rpcmem_alloc(25 /* RPCMEM_HEAP_ID_SYSTEM */, 1 /* RPCMEM_DEFAULT_FLAGS */, 4096);
            printf("  rpcmem_alloc(4096): %s\n", buf ? "OK (DMA/ION shared buffer allocated!)" : "FAIL");
            if (buf) p_rpcmem_free(buf);
        }
        if (p_remote_handle64_open) {
            uint64_t h = 0;
            // Test opening unsigned PD on CDSP (standard path for non-root Hexagon HTP apps)
            int rc = p_remote_handle64_open("file:///libQnnHtpV73Skel.so?QnnHtpV73Skel_skel_handle_invoke&_modver=1.0&_dom=cdsp&_unsignedpd=1", &h);
            printf("  remote_handle64_open(CDSP unsignedpd test): rc=0x%x handle=0x%llx\n", rc, (unsigned long long)h);
            if (rc == 0 && p_remote_handle64_close) p_remote_handle64_close(h);
        }
        dlclose(cdsp);
    }

    const char* qnn_paths[] = {"/vendor/lib64/snap/libQnnHtp.so", "/vendor/lib64/libqnnengine.so", "/vendor/lib64/libSNPE.so"};
    for (const char* qp : qnn_paths) {
        void* ql = dlopen(qp, RTLD_NOW | RTLD_LOCAL);
        if (!ql) {
            printf("dlopen(%s): FAIL (%s)\n", qp, dlerror());
        } else {
            void* sym = dlsym(ql, "QnnInterface_getProviders");
            printf("dlopen(%s): OK (QnnInterface_getProviders=%d)\n", qp, !!sym);
            if (sym) {
                typedef uint32_t (*GetProvFn)(const void***, uint32_t*);
                const void** provs = nullptr;
                uint32_t nprov = 0;
                uint32_t rc = ((GetProvFn)sym)(&provs, &nprov);
                printf("  QnnInterface_getProviders: rc=%u numProviders=%u\n", rc, nprov);
            }
            dlclose(ql);
        }
    }
}

int main() {
    probe_cpu();
    probe_opencl();
    probe_vulkan();
    probe_hexagon_npu();
    return 0;
}
