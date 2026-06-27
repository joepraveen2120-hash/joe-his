window.config = {
  routerBasename: '/',
  extensions: [],
  modes: [],
  customizationService: {},
  showStudyList: true,
  maxNumberOfWebWorkers: 3,
  omitQuotationForMultipartRequest: true,
  showWarningMessageForCrossOrigin: false,
  showCPUFallbackMessage: false,
  showLoadingIndicator: true,
  strictZSpacingForVolumeViewport: true,

  dataSources: [
    {
      friendlyName: 'Joe HIS WADO',
      namespace: '@ohif/extension-default.dataSourcesModule.wado',
      sourceName: 'joe-wado',
      configuration: {
        name: 'joe-wado',
        wadoUriRoot: 'http://localhost:8081/api/radiology/wado',
        qidoRoot: 'http://localhost:8081/api/radiology',
        wadoRoot: 'http://localhost:8081/api/radiology',
        noWado: false,
        singlepart: 'bulkdata,video,pdf',
        enableStudyLazyLoad: true,
        showWarningMessageForCrossOrigin: false,
        showCPUFallbackMessage: false,
        showLoadingIndicator: true,
        requestTransferSyntaxUID: '*',
        omitQuotationForMultipartRequest: true,
        supportsWildcard: false,
        imageRendering: 'wadors',
        thumbnailRendering: 'wadors',
        onConfiguration: (dicomWebConfig, options) => {
          const { params } = options;
          // studyInstanceUids is passed as a query param by the launcher
          if (params?.studyInstanceUids) {
            return {
              ...dicomWebConfig,
              studyInstanceUids: params.studyInstanceUids.split(','),
            };
          }
          return dicomWebConfig;
        },
      },
    },
  ],
  defaultDataSourceName: 'joe-wado',
};
