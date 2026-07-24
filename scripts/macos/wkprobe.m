// SOMA — macOS WKWebView diagnostic probe host (Objective-C).
//
// Loads the prepared frontend (dist/) inside a real WKWebView configured the
// way wry configures the packaged app's webview — the same custom `tauri:`
// scheme registration (setURLSchemeHandler:forURLScheme:) and the same
// autoplay policy (mediaTypesRequiringUserActionForPlayback = None) — then
// injects a driver script that exercises the audio engine and reports JSON
// lines over a script-message bridge. Diagnostics only: scripts/ never ships
// (desktop-prepare.mjs excludes it from dist).
//
// Build & run:
//   clang -fobjc-arc -framework Cocoa -framework WebKit \
//     -o /tmp/wkprobe scripts/macos/wkprobe.m
//   /tmp/wkprobe --root dist --driver scripts/macos/probe-driver.js [--timeout 300]
//
// Every stdout line is one JSON object posted by the driver. Exit codes:
//   0 driver reported {type:"done"} · 1 driver reported {type:"fatal"}
//   2 watchdog timeout             · 3 host-level setup error

#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>

static NSString *ArgValue(NSString *name) {
  NSArray<NSString *> *args = NSProcessInfo.processInfo.arguments;
  NSUInteger i = [args indexOfObject:name];
  if (i == NSNotFound || i + 1 >= args.count) return nil;
  return args[i + 1];
}

static NSString *rootPath;
static NSString *driverSource;

static NSDictionary<NSString *, NSString *> *MimeByExt(void) {
  static NSDictionary *m;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    m = @{
      @"html": @"text/html", @"js": @"text/javascript", @"mjs": @"text/javascript",
      @"css": @"text/css", @"json": @"application/json", @"png": @"image/png",
      @"svg": @"image/svg+xml", @"ico": @"image/x-icon", @"ogg": @"audio/ogg",
      @"mp3": @"audio/mpeg", @"wav": @"audio/wav", @"m4a": @"audio/mp4",
      @"wasm": @"application/wasm", @"woff2": @"font/woff2", @"woff": @"font/woff",
    };
  });
  return m;
}

// Serves the prepared frontend at tauri://localhost/<path>, the packaged
// app's origin shape on macOS. Full-body responses only; the engine fetches
// whole buffers for decodeAudioData, so byte ranges are not needed here.
@interface TauriSchemeHandler : NSObject <WKURLSchemeHandler>
@end
@implementation TauriSchemeHandler
- (void)webView:(WKWebView *)webView startURLSchemeTask:(id<WKURLSchemeTask>)task {
  NSURL *url = task.request.URL;
  NSString *path = url.path.length ? url.path : @"/";
  if ([path isEqualToString:@"/"]) path = @"/index.html";
  NSString *filePath = [rootPath stringByAppendingPathComponent:[path substringFromIndex:1]];
  NSData *data = [NSData dataWithContentsOfFile:filePath];
  if (!data) {
    NSHTTPURLResponse *resp = [[NSHTTPURLResponse alloc] initWithURL:url statusCode:404
        HTTPVersion:@"HTTP/1.1" headerFields:@{@"Content-Length": @"0"}];
    [task didReceiveResponse:resp];
    [task didFinish];
    return;
  }
  // Mirror the packaged app's serving: tauri-utils sniffs content magic first
  // (wasm → application/wasm), then falls back by extension, and unknown
  // extensions fall back to text/html — reproduce that worst case faithfully.
  NSString *mime = MimeByExt()[filePath.pathExtension.lowercaseString];
  if (!mime) {
    if (data.length >= 4 && memcmp(data.bytes, "\0asm", 4) == 0) mime = @"application/wasm";
    else mime = @"text/html";
  }
  NSHTTPURLResponse *resp = [[NSHTTPURLResponse alloc] initWithURL:url statusCode:200
      HTTPVersion:@"HTTP/1.1"
      headerFields:@{@"Content-Type": mime,
                     @"Content-Length": [NSString stringWithFormat:@"%lu", (unsigned long)data.length]}];
  [task didReceiveResponse:resp];
  [task didReceiveData:data];
  [task didFinish];
}
- (void)webView:(WKWebView *)webView stopURLSchemeTask:(id<WKURLSchemeTask>)task {}
@end

@interface Probe : NSObject <NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate>
@property(strong) NSWindow *window;
@property(strong) WKWebView *webView;
@property(assign) double timeoutSeconds;
@end
@implementation Probe

- (NSArray<NSString *> *)discoverAudioAssets {
  NSMutableArray *found = [NSMutableArray array];
  NSSet *exts = [NSSet setWithArray:@[ @"ogg", @"mp3", @"wav", @"m4a" ]];
  NSString *assetsDir = [rootPath stringByAppendingPathComponent:@"assets"];
  NSDirectoryEnumerator *walker = [NSFileManager.defaultManager enumeratorAtPath:assetsDir];
  for (NSString *rel in walker) {
    if ([exts containsObject:rel.pathExtension.lowercaseString]) {
      [found addObject:[@"assets" stringByAppendingPathComponent:rel]];
    }
  }
  [found sortUsingSelector:@selector(compare:)];
  return found;
}

- (void)applicationDidFinishLaunching:(NSNotification *)notification {
  WKWebViewConfiguration *config = [WKWebViewConfiguration new];
  [config setURLSchemeHandler:[TauriSchemeHandler new] forURLScheme:@"tauri"];
  // wry: attributes.autoplay (default true) → no user gesture required
  config.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeNone;
  [config.userContentController addScriptMessageHandler:self name:@"probe"];

  NSData *assetData = [NSJSONSerialization dataWithJSONObject:[self discoverAudioAssets]
                                                      options:0 error:nil];
  NSString *assetJSON = [[NSString alloc] initWithData:assetData encoding:NSUTF8StringEncoding];
  NSString *bootstrap = [NSString stringWithFormat:
    @"window.__PROBE_ASSETS = %@;\n"
     "window.__PROBE_ERRORS = [];\n"
     "window.addEventListener('error', function (e) {"
     "  try { window.__PROBE_ERRORS.push(String((e && (e.message || e.type)) || e)); } catch (_) {}"
     "});\n"
     "window.addEventListener('unhandledrejection', function (e) {"
     "  try { window.__PROBE_ERRORS.push('rejection: ' + String(e && e.reason)); } catch (_) {}"
     "});\n"
     "try { localStorage.setItem('somatone.entered', '1'); } catch (e) {}\n",
    assetJSON];
  [config.userContentController addUserScript:
    [[WKUserScript alloc] initWithSource:bootstrap
                           injectionTime:WKUserScriptInjectionTimeAtDocumentStart
                        forMainFrameOnly:YES]];

  self.webView = [[WKWebView alloc] initWithFrame:NSMakeRect(0, 0, 1280, 800)
                                    configuration:config];
  self.webView.navigationDelegate = self;

  self.window = [[NSWindow alloc] initWithContentRect:NSMakeRect(120, 120, 1280, 800)
                                            styleMask:NSWindowStyleMaskTitled
                                              backing:NSBackingStoreBuffered
                                                defer:NO];
  self.window.title = @"SOMA WK probe";
  self.window.contentView = self.webView;
  [self.window orderFrontRegardless];

  [self.webView loadRequest:
    [NSURLRequest requestWithURL:[NSURL URLWithString:@"tauri://localhost/index.html"]]];

  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(self.timeoutSeconds * NSEC_PER_SEC)),
                 dispatch_get_main_queue(), ^{
    printf("{\"type\":\"watchdog-timeout\"}\n");
    fflush(stdout);
    exit(2);
  });
}

- (void)webView:(WKWebView *)webView didFinishNavigation:(WKNavigation *)navigation {
  [webView evaluateJavaScript:driverSource completionHandler:^(id result, NSError *err) {
    // WKErrorJavaScriptResultTypeIsUnsupported only means the script's value
    // could not be serialised — the driver itself is running fine.
    if (err && !([err.domain isEqualToString:WKErrorDomain]
                 && err.code == WKErrorJavaScriptResultTypeIsUnsupported)) {
      printf("{\"type\":\"fatal\",\"where\":\"driver-inject\",\"error\":\"%s\"}\n",
             err.localizedDescription.UTF8String);
      fflush(stdout);
      exit(1);
    }
  }];
}

// A silent stall and a dead page look identical from the outside — this
// callback names the difference. Exit 3 = the WebContent process terminated
// (wasm/GPU crash class), distinct from the watchdog's exit 2.
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)webView {
  printf("{\"type\":\"webcontent-terminated\"}\n");
  fflush(stdout);
  exit(3);
}

- (void)webView:(WKWebView *)webView didFailNavigation:(WKNavigation *)navigation
      withError:(NSError *)error {
  printf("{\"type\":\"fatal\",\"where\":\"navigation\",\"error\":\"%s\"}\n",
         error.localizedDescription.UTF8String);
  fflush(stdout);
  exit(1);
}

- (void)userContentController:(WKUserContentController *)userContentController
      didReceiveScriptMessage:(WKScriptMessage *)message {
  if (![message.body isKindOfClass:NSString.class]) return;
  NSString *body = (NSString *)message.body;
  printf("%s\n", body.UTF8String);
  fflush(stdout);
  if ([body containsString:@"\"type\":\"done\""]) exit(0);
  if ([body containsString:@"\"type\":\"fatal\""]) exit(1);
}
@end

int main(int argc, char *argv[]) {
  @autoreleasepool {
    NSString *root = ArgValue(@"--root");
    NSString *driver = ArgValue(@"--driver");
    if (!root || !driver) {
      fprintf(stderr, "usage: wkprobe --root <dist-dir> --driver <driver.js> [--timeout s]\n");
      return 3;
    }
    rootPath = [root stringByStandardizingPath];
    if (!rootPath.isAbsolutePath) {
      rootPath = [[NSFileManager.defaultManager.currentDirectoryPath
                   stringByAppendingPathComponent:rootPath] stringByStandardizingPath];
    }
    NSError *readErr = nil;
    driverSource = [NSString stringWithContentsOfFile:driver
                                             encoding:NSUTF8StringEncoding error:&readErr];
    if (!driverSource) {
      fprintf(stderr, "wkprobe: cannot read driver %s: %s\n", driver.UTF8String,
              readErr.localizedDescription.UTF8String);
      return 3;
    }

    NSApplication *app = NSApplication.sharedApplication;
    Probe *probe = [Probe new];
    probe.timeoutSeconds = ArgValue(@"--timeout") ? ArgValue(@"--timeout").doubleValue : 300;
    app.delegate = probe;
    [app setActivationPolicy:NSApplicationActivationPolicyRegular];
    [app run];
  }
  return 0;
}
